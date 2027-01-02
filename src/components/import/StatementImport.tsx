"use client";

import { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FileUp } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { apiService } from "@/lib/services/api";
import { MASKED_AMOUNT } from "@/lib/format";
import { SYSTEM_CATEGORY_NAMES, type CategoryRecord } from "@/lib/categories";
import { InlineHelp } from "@/components/ui/InlineHelp";
import { panel, rise } from "@/components/dashboard/motionKit";
import { btnPrimary, btnSecondary, input, labelCls, shortDate } from "@/components/portfolio/shared";

type Kind = "interest" | "fee" | "tax" | "credit" | "debit";

interface Row {
  date: string;
  description: string;
  amount: number;
  balance: number | null;
  kind: Kind;
  seq: number;
}

interface Parsed {
  bank: string | null;
  product: string | null;
  accountNo: string;
  periodStart: string | null;
  periodEnd: string | null;
  opening: number | null;
  rows: Row[];
  balanceMismatches: number;
  existingRefs: string[];
}

const NEW_CATEGORY = "__new";
const BANK_MEMORY = "pf_estmt_bank:";
const refOf = (acct: string, r: Row) => `estmt:${acct}:${r.date}:${r.kind}:${r.seq}`;
const idr = (v: number) => `Rp ${new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`;

function rememberedBank(acct: string) {
  try {
    return localStorage.getItem(BANK_MEMORY + acct.slice(-4));
  } catch {
    return null;
  }
}

/** Impor bunga tabungan harian dari PDF e-statement. */
export function StatementImport() {
  const { banks, categories, hideNumbers, showAlert, refreshData } = useAppState();
  const money = (v: number) => (hideNumbers ? MASKED_AMOUNT : idr(v));
  const fileInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [bankId, setBankId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);

  const targetBanks = banks.filter((b) => b.account_type !== "credit_card" && b.account_type !== "paylater");
  const incomeRoots = (categories as CategoryRecord[]).filter((c) => c.type === "income" && !c.parentId && !SYSTEM_CATEGORY_NAMES.includes(c.name));
  const interestCategory = incomeRoots.find((c) => /bunga/i.test(c.name) && !/deposito/i.test(c.name));

  const read = async (f: File | null = file) => {
    if (!f) return showAlert("Pilih file PDF e-statement dulu.", "error");
    setParsing(true);
    const res = await apiService.parseBankStatement(f, password);
    setParsing(false);
    if (res.status !== "success") {
      if (res.needsPassword) {
        setNeedsPassword(true);
        setTimeout(() => passwordInput.current?.focus(), 50);
        // Belum isi password: cukup tampilkan kolom password, bukan pesan gagal
        if (!password) return;
      }
      return showAlert(res.message || "PDF tidak bisa dibaca.", "error");
    }
    const data = res.data as Parsed;
    setParsed(data);
    setPassword("");
    setNeedsPassword(false);
    setExcluded(new Set());
    // Rekening tujuan: yang terakhir dipakai untuk no. rekening ini, lalu yang no. rekeningnya cocok, lalu nama berisi "neo"
    const last4 = data.accountNo.slice(-4);
    const guess =
      targetBanks.find((b) => b.id === rememberedBank(data.accountNo)) ||
      targetBanks.find((b) => String(b.account_number || "").endsWith(last4)) ||
      (data.bank === "Bank Neo Commerce" ? targetBanks.filter((b) => /neo/i.test(b.name)).sort((a, b) => a.name.length - b.name.length)[0] : undefined);
    setBankId(guess?.id ?? "");
    setCategoryId(interestCategory?.id ?? NEW_CATEGORY);
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.type && f.type !== "application/pdf") return showAlert("Pilih file PDF.", "error");
    setFile(f);
    setParsed(null);
    read(f);
  };

  const view = useMemo(() => {
    if (!parsed) return null;
    const existing = new Set(parsed.existingRefs);
    const interest = parsed.rows.filter((r) => r.kind === "interest").map((r) => ({ ...r, ref: refOf(parsed.accountNo, r), duplicate: existing.has(refOf(parsed.accountNo, r)) }));
    const selected = interest.filter((r) => !r.duplicate && !excluded.has(r.ref));
    const total = interest.reduce((s, r) => s + r.amount, 0);
    // Bunga setahun setara: bunga harian / saldo sebelum bunga x 365, dirata-rata
    const rates = interest.filter((r) => r.balance != null && r.balance - r.amount > 0).map((r) => (r.amount / (r.balance! - r.amount)) * 365 * 100);
    const others = parsed.rows.filter((r) => r.kind !== "interest");
    return {
      interest,
      selected,
      total,
      selectedTotal: selected.reduce((s, r) => s + r.amount, 0),
      avgRate: rates.length ? rates.reduce((s, v) => s + v, 0) / rates.length : null,
      closing: parsed.rows.at(-1)?.balance ?? null,
      others,
      duplicates: interest.filter((r) => r.duplicate).length,
    };
  }, [parsed, excluded]);

  const toggle = (ref: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });

  const save = async () => {
    if (!parsed || !view) return;
    if (!bankId) return showAlert("Pilih rekening tujuan bunga.", "error");
    if (view.selected.length === 0) return showAlert("Tidak ada bunga yang dipilih.", "error");
    setSaving(true);
    const res = await apiService.importStatementInterest({
      bankId,
      categoryId: categoryId === NEW_CATEGORY ? null : categoryId,
      accountNo: parsed.accountNo,
      rows: view.selected.map((r) => ({ date: r.date, amount: r.amount, seq: r.seq })),
    });
    setSaving(false);
    if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan.", "error");
    try {
      localStorage.setItem(BANK_MEMORY + parsed.accountNo.slice(-4), bankId);
    } catch {
      // tidak apa-apa, pilihan rekening tidak diingat
    }
    showAlert(res.message || "Tersimpan.", "success", "Bunga tabungan tercatat");
    setParsed(null);
    setFile(null);
    await refreshData();
  };

  const bankName = targetBanks.find((b) => b.id === bankId)?.name;

  return (
    <div className="space-y-6">
      <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5 sm:p-6`} aria-labelledby="estmt-upload">
        <h2 id="estmt-upload" className="text-base font-medium text-fg">
          Upload e-statement
        </h2>
        <p className="mt-1 text-sm text-fg-secondary">
          Bunga tabungan harian diambil dari tabel mutasi, lalu dicatat sebagai pemasukan per hari. Saat ini yang didukung: e-statement Bank Neo Commerce.
        </p>
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files?.[0]);
          }}
          className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line-strong p-4"
        >
          <FileUp className="size-5 shrink-0 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
          <p className="min-w-0 flex-1 truncate text-sm text-fg-secondary">{file ? file.name : "Tarik PDF ke sini, atau pilih file"}</p>
          <input ref={fileInput} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} aria-label="Pilih PDF e-statement" />
          <button type="button" className={btnSecondary} onClick={() => fileInput.current?.click()} disabled={parsing}>
            Pilih PDF
          </button>
        </div>
        {needsPassword && (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              read();
            }}
          >
            <p className="w-full text-sm text-fg-secondary">PDF ini dikunci password. Isi passwordnya lalu buka.</p>
            <div className="min-w-48 flex-1">
              <label htmlFor="estmt-pw" className={`${labelCls} flex items-center gap-1`}>
                Password PDF
                <InlineHelp label="Password PDF">
                  Biasanya tanggal lahir (misal DDMMYYYY), sesuai info dari bank. Dipakai sekali untuk membuka file, tidak disimpan di aplikasi.
                </InlineHelp>
              </label>
              <input
                ref={passwordInput}
                id="estmt-pw"
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={input}
              />
            </div>
            <button type="submit" className={btnPrimary} disabled={parsing || !file || !password}>
              {parsing ? "Membaca..." : "Buka PDF"}
            </button>
          </form>
        )}
        {parsing && !needsPassword && (
          <p className="mt-3 text-sm text-fg-muted" role="status">
            Membaca PDF...
          </p>
        )}
      </motion.section>

      {parsed && view && (
        <>
          <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5 sm:p-6`} aria-labelledby="estmt-summary">
            <h2 id="estmt-summary" className="text-sm text-fg-secondary">
              {parsed.product || "Tabungan"} · {parsed.bank || "Bank"} · rekening …{parsed.accountNo.slice(-4)}
            </h2>
            <p className="mt-1 font-heading text-4xl font-medium tracking-[var(--tracking-display)] text-fg tabular-nums">{money(view.total)}</p>
            <p className="mt-1 text-sm text-fg-muted">
              Bunga {view.interest.length} hari
              {parsed.periodStart && parsed.periodEnd ? ` · ${shortDate(parsed.periodStart)} sampai ${shortDate(parsed.periodEnd)}` : ""}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line-subtle pt-4 text-sm sm:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-xs text-fg-muted">Rata-rata per hari</dt>
                <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">{view.interest.length ? money(view.total / view.interest.length) : "–"}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-fg-muted">Setara per tahun</dt>
                <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">
                  {view.avgRate == null ? "–" : hideNumbers ? "••%" : `±${view.avgRate.toFixed(2).replace(".", ",")}%`}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-fg-muted">Saldo akhir</dt>
                <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">{view.closing == null ? "–" : money(view.closing)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-fg-muted">Cek saldo</dt>
                <dd className={`mt-0.5 truncate font-medium ${parsed.balanceMismatches ? "text-warning" : "text-success"}`}>
                  {parsed.balanceMismatches ? `${parsed.balanceMismatches} baris tidak cocok` : `Cocok, ${parsed.rows.length} baris`}
                </dd>
              </div>
            </dl>
            {parsed.balanceMismatches > 0 && (
              <p role="alert" className="mt-4 text-sm text-warning">
                Ada saldo yang tidak cocok dengan mutasinya, kemungkinan ada baris yang salah terbaca. Cocokkan dulu dengan PDF sebelum menyimpan.
              </p>
            )}
          </motion.section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className={`${panel} p-5 sm:p-6 lg:col-span-1`} aria-labelledby="estmt-settings">
              <h2 id="estmt-settings" className="text-base font-medium text-fg">
                Simpan ke
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="estmt-bank" className={labelCls}>
                    Rekening tujuan
                  </label>
                  <select id="estmt-bank" value={bankId} onChange={(e) => setBankId(e.target.value)} className={input}>
                    <option value="">Pilih rekening...</option>
                    {targetBanks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.wallet_name ? ` (${b.wallet_name})` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-fg-muted">Pilih rekening di aplikasi yang sama dengan rekening …{parsed.accountNo.slice(-4)} di e-statement.</p>
                </div>
                <div>
                  <label htmlFor="estmt-cat" className={labelCls}>
                    Kategori pemasukan
                  </label>
                  <select id="estmt-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={input}>
                    {!interestCategory && <option value={NEW_CATEGORY}>Bunga Tabungan (kategori baru)</option>}
                    {incomeRoots.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {view.others.length > 0 && (
                  <p className="text-xs text-fg-muted">
                    {view.others.length} mutasi lain (transfer, top up, biaya) tidak ikut diimpor di sini.
                  </p>
                )}
                <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-4">
                  <div className="min-w-0 text-sm">
                    <p className="text-xs text-fg-muted">{view.selected.length} hari dipilih</p>
                    <p className="truncate font-medium tabular-nums text-fg">{money(view.selectedTotal)}</p>
                  </div>
                  <button type="button" className={btnPrimary} onClick={save} disabled={saving || view.selected.length === 0 || !bankId}>
                    {saving ? "Menyimpan..." : "Simpan bunga"}
                  </button>
                </div>
                {bankName && view.selected.length > 0 && (
                  <p className="text-xs text-fg-muted">
                    Saldo {bankName} di aplikasi bertambah {money(view.selectedTotal)}.
                  </p>
                )}
              </div>
            </section>

            <section className={`${panel} p-5 sm:p-6 lg:col-span-2`} aria-labelledby="estmt-rows">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="estmt-rows" className="text-base font-medium text-fg">
                  Bunga harian
                </h2>
                {view.duplicates > 0 && <p className="text-xs text-fg-muted">{view.duplicates} hari sudah pernah diimpor, dilewati</p>}
              </div>
              <ul className="mt-2 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {view.interest.map((r) => {
                  const checked = !r.duplicate && !excluded.has(r.ref);
                  return (
                    <li key={r.ref} className="border-b border-line-subtle">
                      <label className={`flex items-center gap-3 py-2.5 text-sm ${r.duplicate ? "opacity-60" : "cursor-pointer"}`}>
                        <input type="checkbox" checked={checked} disabled={r.duplicate} onChange={() => toggle(r.ref)} className="size-4 accent-[var(--accent)]" />
                        <span className="min-w-0 flex-1 text-fg-secondary">
                          {shortDate(r.date)}
                          {r.duplicate && <span className="ml-1 text-xs text-fg-muted">sudah ada</span>}
                        </span>
                        <span className="tabular-nums text-success">+{money(r.amount)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
