"use client";

import React, { useMemo, useRef, useState } from "react";
import { useAppState } from "@/hooks/useAppState";
import { apiService } from "@/lib/services/api";
import { computeReimburseCoverage } from "@/lib/reimburse";
import { CategorySelect } from "./ui/CategorySelect";
import type { CategoryRecord } from "@/lib/categories";
import { Briefcase, CheckCircle2, FileUp, Loader2, Receipt, Save, Upload, X } from "lucide-react";

interface ParsedRow {
  ref: string;
  date: string;
  time: string;
  service: string;
  from: string;
  to: string;
  payment: string;
  amount: number;
}

interface PreviewRow extends ParsedRow {
  include: boolean;
  duplicate: boolean;
  categoryId: string;
  reimbursable: boolean;
}

const TRANSPORT = /^go(ride|car|bluebird|box|transit|send)/i;

/** Cari kategori pengeluaran: kategori utama cocok `rootRe`, lalu subkategori cocok `subRe` bila ada. */
function findCategory(categories: CategoryRecord[], rootRe: RegExp, subRe?: RegExp) {
  const roots = categories.filter((c) => c.type === "expense" && !c.parentId && rootRe.test(c.name));
  for (const root of roots) {
    if (!subRe) return root.id;
    const sub = categories.find((c) => c.parentId === root.id && subRe.test(c.name));
    if (sub) return sub.id;
  }
  return roots[0]?.id || "";
}

function suggestCategory(categories: CategoryRecord[], service: string) {
  if (/gotransit/i.test(service)) return findCategory(categories, /transport/i, /commuter|krl/i);
  if (/^go(ride|car|bluebird)/i.test(service)) return findCategory(categories, /transport/i, /gojek|ojek|ojol|online/i);
  if (/gofood/i.test(service)) return findCategory(categories, /makan|minum/i, /makan luar|resto|online|food/i);
  if (/go(mart|shop)/i.test(service)) return findCategory(categories, /kebutuhan|belanja/i);
  return "";
}

const isWeekday = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day >= 1 && day <= 5;
};

const describe = (r: ParsedRow) =>
  r.to ? `${r.service} · ${r.from} → ${r.to}` : `${r.service}${r.from ? ` · ${r.from}` : ""}`;

const cleanNumber = (s: string) => Number(s.replace(/\D/g, "")) || 0;

export function ImportGojekView() {
  const { banks, categories, transactions, settings, formatRp, showAlert, saveSetting, importGojek } = useAppState();

  const gopay = banks.find((b) => /gopay/i.test(b.name));
  const fallbackBank = banks.some((b) => b.id === settings.defaultBankId) ? settings.defaultBankId! : "";
  const [bankId, setBankId] = useState("");
  const selectedBankId = bankId || gopay?.id || fallbackBank;

  const [limitInput, setLimitInput] = useState("");
  const savedLimit = settings.reimburseLimit ?? 0;
  const limitValue = limitInput ? cleanNumber(limitInput) : savedLimit;

  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [meta, setMeta] = useState<{ fileName: string; period: string | null; statedTotal: number | null } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.type && file.type !== "application/pdf") {
      showAlert("Pilih file PDF riwayat transaksi dari aplikasi Gojek.", "error");
      return;
    }
    setParsing(true);
    try {
      const res = await apiService.parseGojekPdf(file);
      if (res.status !== "success") {
        showAlert(res.message || "PDF tidak bisa dibaca.", "error");
        return;
      }
      const existing = new Set<string>(res.data.existingRefs || []);
      const parsed: ParsedRow[] = res.data.rows;
      setRows(
        parsed.map((r) => {
          const duplicate = existing.has(r.ref);
          return {
            ...r,
            duplicate,
            include: !duplicate,
            categoryId: suggestCategory(categories, r.service),
            // Transport di hari kerja dianggap perjalanan kantor; makan & lainnya pilih sendiri
            reimbursable: TRANSPORT.test(r.service) && isWeekday(r.date),
          };
        })
      );
      setMeta({ fileName: file.name, period: res.data.period, statedTotal: res.data.statedTotal });
    } catch {
      showAlert("Gagal mengunggah file. Coba lagi.", "error");
    } finally {
      setParsing(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const update = (ref: string, patch: Partial<PreviewRow>) =>
    setRows((list) => list.map((r) => (r.ref === ref ? { ...r, ...patch } : r)));

  const selected = rows.filter((r) => r.include && !r.duplicate);
  const parsedTotal = rows.reduce((s, r) => s + r.amount, 0);

  // Cakupan limit: transaksi yang sudah ada + yang akan diimpor (dicentang kantor)
  const coverage = useMemo(() => {
    const incoming = [...selected]
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
      .map((r) => ({ id: `new:${r.ref}`, type: "expense", date: r.date, amount: r.amount, reimbursable: r.reimbursable }));
    return computeReimburseCoverage([...incoming, ...transactions], limitValue);
  }, [selected, transactions, limitValue]);

  const selectedTotals = selected.reduce(
    (acc, r) => {
      acc.total += r.amount;
      if (r.reimbursable) {
        const c = coverage.byId.get(`new:${r.ref}`);
        acc.covered += c?.covered ?? 0;
        acc.personal += c ? c.personal : r.amount;
      } else acc.personal += r.amount;
      return acc;
    },
    { total: 0, covered: 0, personal: 0 }
  );

  const saveLimit = async () => {
    const res = await saveSetting("reimburseLimit", cleanNumber(limitInput));
    if (res.status === "success") {
      showAlert(res.message || "Limit tersimpan.", "success");
      setLimitInput("");
    } else showAlert(res.message || "Gagal menyimpan limit.", "error");
  };

  const handleImport = async () => {
    if (!selectedBankId) return showAlert("Pilih rekening pembayaran (mis. GoPay).", "error");
    const missing = selected.find((r) => !r.categoryId);
    if (missing) return showAlert(`Pilih kategori untuk ${missing.service} tanggal ${missing.date}.`, "error");
    setSaving(true);
    const res = await importGojek(
      selected.map((r) => ({
        ref: r.ref,
        date: r.date,
        amount: r.amount,
        description: describe(r),
        categoryId: r.categoryId,
        bankId: selectedBankId,
        reimbursable: r.reimbursable,
      }))
    );
    setSaving(false);
    if (res.status === "success") {
      showAlert(res.message || "Transaksi tersimpan.", "success", "Import Gojek");
      setRows([]);
      setMeta(null);
    } else showAlert(res.message || "Gagal menyimpan transaksi.", "error");
  };

  const months = [...new Set(selected.filter((r) => r.reimbursable).map((r) => r.date.slice(0, 7)))].sort();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 text-white sm:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-200">Import otomatis</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Import riwayat Gojek</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/60">
          Di aplikasi Gojek: Profil → Riwayat transaksi → unduh PDF. Upload di sini, cek pratinjaunya, lalu simpan. Transaksi
          yang sudah pernah diimpor otomatis dilewati.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Kiri: upload & pengaturan */}
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragOver ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-white"
            }`}
          >
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              {parsing ? <Loader2 className="size-6 animate-spin" /> : <FileUp className="size-6" />}
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">{parsing ? "Membaca PDF..." : "Upload PDF riwayat Gojek"}</p>
            <p className="mt-1 text-xs text-slate-500">Tarik file ke sini atau pilih dari perangkat.</p>
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={parsing}
              onClick={() => fileInput.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Upload className="size-4" /> Pilih file PDF
            </button>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div>
              <label htmlFor="gojek-bank" className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Dibayar dari rekening
              </label>
              <select
                id="gojek-bank"
                value={selectedBankId}
                onChange={(e) => setBankId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Pilih rekening...</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {!gopay && (
                <p className="mt-1.5 text-[10px] leading-relaxed text-amber-700">
                  Belum ada rekening GoPay. Tambahkan dulu di Rekening Bank (tipe E-Wallet) supaya saldonya ikut terpotong.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="gojek-limit" className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Limit reimburse kantor / bulan
              </label>
              <div className="flex gap-2">
                <input
                  id="gojek-limit"
                  inputMode="numeric"
                  value={limitInput || (savedLimit ? new Intl.NumberFormat("id-ID").format(savedLimit) : "")}
                  onChange={(e) => {
                    const n = cleanNumber(e.target.value);
                    setLimitInput(n ? new Intl.NumberFormat("id-ID").format(n) : " ");
                  }}
                  placeholder="1.000.000"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 p-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  disabled={!limitInput}
                  onClick={saveLimit}
                  className="rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Simpan
                </button>
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                Biaya kerja dihitung urut tanggal. Selama limit masih ada, ditanggung kantor; setelah habis, sisanya jadi
                tanggungan pribadi. Kosongkan (0) untuk memakai jumlah reimburse yang diterima.
              </p>
            </div>
          </div>
        </div>

        {/* Kanan: pratinjau */}
        <div className="space-y-4 lg:col-span-2">
          {!meta ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
              <Receipt className="size-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">Belum ada file</p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                Setelah PDF diupload, transaksinya muncul di sini dengan kategori yang sudah ditebak. Perjalanan di hari kerja
                otomatis ditandai &quot;Kantor&quot;.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{meta.fileName}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {meta.period || "Periode tidak terbaca"} · {rows.length} transaksi · {formatRp(parsedTotal)}
                    {meta.statedTotal !== null &&
                      (meta.statedTotal === parsedTotal ? (
                        <span className="ml-1.5 inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="size-3.5" /> cocok dengan total di PDF
                        </span>
                      ) : (
                        <span className="ml-1.5 text-amber-700">· total di PDF {formatRp(meta.statedTotal)}, cek ulang</span>
                      ))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRows([]);
                    setMeta(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                >
                  <X className="size-3.5" /> Batal
                </button>
              </div>

              <ul className="space-y-2.5">
                {rows.map((r) => {
                  const c = coverage.byId.get(`new:${r.ref}`);
                  const status = !r.reimbursable
                    ? null
                    : !c || c.covered === 0
                      ? { text: "Lewat limit · pribadi", cls: "bg-amber-50 text-amber-700" }
                      : c.personal > 0
                        ? { text: `Sebagian · pribadi ${formatRp(c.personal)}`, cls: "bg-amber-50 text-amber-700" }
                        : { text: "Ditanggung kantor", cls: "bg-sky-50 text-sky-700" };
                  return (
                    <li
                      key={r.ref}
                      className={`rounded-2xl border p-4 transition ${
                        r.duplicate ? "border-slate-100 bg-slate-50 opacity-60" : r.include ? "border-slate-200 bg-white" : "border-slate-100 bg-slate-50/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          aria-label={`Impor ${r.service} ${r.date}`}
                          checked={r.include && !r.duplicate}
                          disabled={r.duplicate}
                          onChange={(e) => update(r.ref, { include: e.target.checked })}
                          className="mt-1 size-4 shrink-0 accent-emerald-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800">
                                {r.service}
                                <span className="ml-2 text-xs font-normal text-slate-400">
                                  {new Date(r.date + "T00:00:00").toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" })} · {r.time}
                                </span>
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500">{r.to ? `${r.from} → ${r.to}` : r.from}</p>
                            </div>
                            <p className="text-sm font-semibold tabular-nums text-slate-900">{formatRp(r.amount)}</p>
                          </div>
                          {r.duplicate ? (
                            <p className="mt-2 text-[11px] font-semibold text-slate-500">Sudah pernah diimpor, dilewati.</p>
                          ) : (
                            r.include && (
                              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                                <div className="min-w-0 flex-1">
                                  <CategorySelect
                                    categories={categories}
                                    type="expense"
                                    size="sm"
                                    value={r.categoryId}
                                    onChange={(id) => update(r.ref, { categoryId: id })}
                                  />
                                </div>
                                <label
                                  className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                                    r.reimbursable ? "border-sky-200 bg-sky-50 text-sky-800" : "border-slate-200 text-slate-600"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={r.reimbursable}
                                    onChange={(e) => update(r.ref, { reimbursable: e.target.checked })}
                                    className="size-3.5 accent-sky-600"
                                  />
                                  <Briefcase className="size-3.5" /> Kantor
                                </label>
                                {status && (
                                  <span className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold ${status.cls}`}>{status.text}</span>
                                )}
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Ringkasan & simpan */}
              <div className="sticky bottom-4 z-10 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="grid grid-cols-3 gap-4 text-xs">
                    <div>
                      <p className="text-slate-400">{selected.length} dipilih</p>
                      <p className="font-semibold tabular-nums text-slate-900">{formatRp(selectedTotals.total)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Ditanggung kantor</p>
                      <p className="font-semibold tabular-nums text-sky-700">{formatRp(selectedTotals.covered)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Pribadi</p>
                      <p className="font-semibold tabular-nums text-slate-700">{formatRp(selectedTotals.personal)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving || selected.length === 0}
                    onClick={handleImport}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Simpan {selected.length} transaksi
                  </button>
                </div>
                {months.map((m) => {
                  const mc = coverage.months[m];
                  if (!mc) return null;
                  return (
                    <p key={m} className="mt-2 text-[11px] text-slate-500">
                      Limit {new Date(m + "-01T00:00:00").toLocaleDateString("id-ID", { month: "long", year: "numeric" })}:{" "}
                      {mc.limit > 0 ? (
                        <>
                          terpakai {formatRp(mc.covered)} dari {formatRp(mc.limit)}
                          {mc.limitSource === "received" ? " (reimburse diterima)" : ""} · sisa {formatRp(mc.remaining)}
                        </>
                      ) : (
                        "belum ada limit atau reimburse bulan ini, jadi semua dihitung pribadi dulu."
                      )}
                    </p>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
