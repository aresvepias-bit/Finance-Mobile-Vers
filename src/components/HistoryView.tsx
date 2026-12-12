"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Briefcase,
  BriefcaseBusiness,
  Percent,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useAppState, useWalletScope } from "@/hooks/useAppState";
import { WalletSwitcher } from "./ui/WalletSwitcher";
import { CategorySelect } from "./ui/CategorySelect";
import { CategoryIcon } from "./ui/categoryVisuals";
import { Modal } from "./ui/Modal";
import { SYSTEM_CATEGORY_NAMES } from "@/lib/categories";
import { computeReimburseCoverage } from "@/lib/reimburse";
import { canWrite } from "@/lib/users";

type Period = "this-month" | "last-month" | "7d" | "30d" | "all" | "custom";
type Kind = "all" | "expense" | "income" | "transfer";
type Office = "all" | "office" | "not-office";

const PERIODS: { id: Period; label: string }[] = [
  { id: "this-month", label: "Bulan ini" },
  { id: "last-month", label: "Bulan lalu" },
  { id: "7d", label: "7 hari" },
  { id: "30d", label: "30 hari" },
  { id: "all", label: "Semua" },
  { id: "custom", label: "Pilih tanggal" },
];
const PAGE = 150;

const field =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 disabled:bg-slate-50 disabled:text-slate-400";
const label = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function periodRange(period: Period, from: string, to: string): [string, string] | null {
  const now = new Date();
  switch (period) {
    case "this-month":
      return [ymd(new Date(now.getFullYear(), now.getMonth(), 1)), ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
    case "last-month":
      return [ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), ymd(new Date(now.getFullYear(), now.getMonth(), 0))];
    case "7d":
      return [ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), ymd(now)];
    case "30d":
      return [ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), ymd(now)];
    case "custom":
      return [from || "0000-01-01", to || "9999-12-31"];
    default:
      return null;
  }
}

interface Tx {
  id: string;
  type: string;
  date: string;
  amount: number;
  description?: string;
  categoryId?: string;
  categoryName?: string;
  category?: string;
  subCategoryId?: string | null;
  subCategoryName?: string | null;
  bank?: string;
  bankId?: string;
  bankName?: string;
  discount?: number;
  reimbursable?: boolean;
}

const isTransferTx = (t: Tx) => SYSTEM_CATEGORY_NAMES.includes(t.categoryName || t.category || "");

export function HistoryView() {
  const { user, categories, formatRp, settings, bulkTransactions, showConfirm, showAlert, syncing } = useAppState();
  const { banks, transactions: rawTransactions } = useWalletScope();
  const transactions = rawTransactions as Tx[];
  const writable = !!user && canWrite(user.role);

  // Filter
  const [period, setPeriod] = useState<Period>("this-month");
  const [from, setFrom] = useState(() => ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [to, setTo] = useState(() => ymd(new Date()));
  const [kind, setKind] = useState<Kind>("all");
  const [categoryId, setCategoryId] = useState("");
  const [bankId, setBankId] = useState("");
  const [office, setOffice] = useState<Office>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  // Pilihan untuk aksi massal
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [categoryModal, setCategoryModal] = useState(false);
  const [newCategory, setNewCategory] = useState("");

  const coverage = useMemo(
    () => computeReimburseCoverage(transactions, settings.reimburseLimit).byId,
    [transactions, settings.reimburseLimit]
  );

  const filtered = useMemo(() => {
    const range = periodRange(period, from, to);
    const q = query.trim().toLowerCase();
    return transactions.filter((t) => {
      if (range && (!t.date || t.date < range[0] || t.date > range[1])) return false;
      const transfer = isTransferTx(t);
      if (kind === "transfer" && !transfer) return false;
      if ((kind === "expense" || kind === "income") && (transfer || t.type !== kind)) return false;
      if (categoryId && t.categoryId !== categoryId && t.subCategoryId !== categoryId) return false;
      if (bankId && (t.bankId ?? t.bank) !== bankId) return false;
      if (office === "office" && !t.reimbursable) return false;
      if (office === "not-office" && (t.reimbursable || t.type !== "expense" || transfer)) return false;
      if (q) {
        const hay = `${t.description} ${t.categoryName} ${t.subCategoryName ?? ""} ${t.bankName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, period, from, to, kind, categoryId, bankId, office, query]);

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    let officeCost = 0;
    for (const t of filtered) {
      if (isTransferTx(t)) continue;
      const amt = Number(t.amount) || 0;
      if (t.type === "expense") {
        expense += amt;
        if (t.reimbursable) officeCost += amt;
      } else if (t.type === "income") income += amt;
    }
    return { expense, income, officeCost };
  }, [filtered]);

  // Hanya transaksi yang masih terlihat di filter yang ikut diproses
  const chosen = useMemo(() => filtered.filter((t) => selected.has(t.id)), [filtered, selected]);
  const chosenTotal = chosen.reduce((s, t) => s + (isTransferTx(t) ? 0 : Number(t.amount) || 0), 0);
  const chosenExpense = chosen.filter((t) => t.type === "expense" && !isTransferTx(t));
  const chosenTypes = new Set(chosen.map((t) => t.type));
  const chosenHasTransfer = chosen.some(isTransferTx);
  const categoryType = !chosenHasTransfer && chosenTypes.size === 1 ? [...chosenTypes][0] : null;
  const allChosen = filtered.length > 0 && chosen.length === filtered.length;

  const shown = filtered.slice(0, limit);
  const groups = useMemo(() => {
    const map = new Map<string, Tx[]>();
    for (const t of shown) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return [...map.entries()];
  }, [shown]);

  const toggle = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const resetFilters = () => {
    setPeriod("this-month");
    setKind("all");
    setCategoryId("");
    setBankId("");
    setOffice("all");
    setQuery("");
    setLimit(PAGE);
  };

  const run = async (payload: Parameters<typeof bulkTransactions>[0]) => {
    const res = await bulkTransactions(payload);
    if (res.status === "success") {
      showAlert(res.message || "Berhasil diperbarui", "success");
      setSelected(new Set());
      return true;
    }
    showAlert(res.message || "Gagal memproses transaksi", "error");
    return false;
  };

  const markOffice = (value: boolean) => {
    if (chosenExpense.length === 0) {
      showAlert("Hanya pengeluaran (bukan transfer) yang bisa ditandai ditanggung kantor.", "error");
      return;
    }
    run({ action: "reimbursable", ids: chosen.map((t) => t.id), reimbursable: value });
  };

  const removeChosen = () => {
    showConfirm(
      `Hapus ${chosen.length} transaksi (${formatRp(chosenTotal)})? Saldo rekening ikut berubah dan tidak bisa dibatalkan.`,
      () => run({ action: "delete", ids: chosen.map((t) => t.id) }),
      { title: "Hapus transaksi terpilih", type: "danger" }
    );
  };

  const saveCategory = async () => {
    if (!newCategory) return;
    if (await run({ action: "category", ids: chosen.map((t) => t.id), categoryId: newCategory })) {
      setCategoryModal(false);
      setNewCategory("");
    }
  };

  return (
    <div className="space-y-5 pb-24">
      <WalletSwitcher />

      {/* Filter */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">Riwayat Transaksi</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Saring transaksi, centang beberapa, lalu ubah sekaligus{writable ? " (misal tandai ditanggung kantor)" : ""}.
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="size-3.5" /> Reset filter
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Periode">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => {
                setPeriod(p.id);
                setLimit(PAGE);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                period === p.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {period === "custom" && (
          <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="hist-from">Dari</label>
              <input id="hist-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={field} />
            </div>
            <div>
              <label className={label} htmlFor="hist-to">Sampai</label>
              <input id="hist-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={field} />
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={label} htmlFor="hist-kind">Jenis</label>
            <select
              id="hist-kind"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Kind);
                setCategoryId("");
              }}
              className={field}
            >
              <option value="all">Semua jenis</option>
              <option value="expense">Pengeluaran</option>
              <option value="income">Pemasukan</option>
              <option value="transfer">Transfer</option>
            </select>
          </div>
          <div>
            <span className={label}>Kategori</span>
            {kind === "expense" || kind === "income" ? (
              <CategorySelect
                categories={categories}
                type={kind}
                value={categoryId}
                onChange={setCategoryId}
                emptyOptionLabel="Semua kategori"
                placeholder="Semua kategori"
                size="sm"
              />
            ) : (
              <select disabled className={field} aria-label="Kategori">
                <option>Pilih jenis dulu</option>
              </select>
            )}
          </div>
          <div>
            <label className={label} htmlFor="hist-bank">Rekening</label>
            <select id="hist-bank" value={bankId} onChange={(e) => setBankId(e.target.value)} className={field}>
              <option value="">Semua rekening</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="hist-office">Reimburse kantor</label>
            <select id="hist-office" value={office} onChange={(e) => setOffice(e.target.value as Office)} className={field}>
              <option value="all">Semua</option>
              <option value="office">Ditanggung kantor</option>
              <option value="not-office">Pengeluaran belum ditandai</option>
            </select>
          </div>
          <div>
            <label className={label} htmlFor="hist-q">Cari</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="hist-q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Gojek, makan, BCA..."
                className={`${field} pl-8`}
              />
            </div>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">Transaksi</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{filtered.length}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Pengeluaran</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-rose-600">{formatRp(totals.expense)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Pemasukan</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-emerald-700">{formatRp(totals.income)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Ditanggung kantor</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-sky-700">{formatRp(totals.officeCost)}</dd>
          </div>
        </dl>
      </section>

      {/* Daftar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <AlertCircle className="mx-auto mb-2 size-8 text-slate-300" />
            <p className="text-xs font-semibold text-slate-500">Tidak ada transaksi yang cocok dengan filter.</p>
          </div>
        ) : (
          <>
            {writable && (
              <label className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={allChosen}
                  ref={(el) => {
                    if (el) el.indeterminate = chosen.length > 0 && !allChosen;
                  }}
                  onChange={(e) => toggle(filtered.map((t) => t.id), e.target.checked)}
                  className="size-4 accent-emerald-600"
                />
                Pilih semua hasil filter ({filtered.length})
              </label>
            )}

            {groups.map(([date, items]) => {
              const dayLabel = new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              });
              const dayExpense = items.reduce(
                (s, t) => s + (t.type === "expense" && !isTransferTx(t) ? Number(t.amount) || 0 : 0),
                0
              );
              const dayIds = items.map((t) => t.id);
              const dayAll = dayIds.every((id) => selected.has(id));
              return (
                <section key={date} aria-label={dayLabel}>
                  <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2">
                    {writable && (
                      <input
                        type="checkbox"
                        aria-label={`Pilih semua transaksi ${dayLabel}`}
                        checked={dayAll}
                        onChange={(e) => toggle(dayIds, e.target.checked)}
                        className="size-4 accent-emerald-600"
                      />
                    )}
                    <p className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">
                      {dayLabel}
                      <span className="ml-1.5 font-normal text-slate-400">· {items.length} transaksi</span>
                    </p>
                    {dayExpense > 0 && (
                      <p className="shrink-0 text-xs font-semibold tabular-nums text-slate-600">{formatRp(dayExpense)}</p>
                    )}
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {items.map((t) => (
                      <Row
                        key={t.id}
                        t={t}
                        checked={selected.has(t.id)}
                        onToggle={writable ? (on) => toggle([t.id], on) : undefined}
                        formatRp={formatRp}
                        coverage={coverage.get(t.id)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}

            {filtered.length > limit && (
              <div className="border-t border-slate-100 p-3 text-center">
                <button
                  type="button"
                  onClick={() => setLimit((l) => l + PAGE)}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
                >
                  Tampilkan {Math.min(PAGE, filtered.length - limit)} lagi ({filtered.length - limit} tersisa)
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Aksi massal */}
      {/* Lewat portal ke body: wrapper halaman punya transform (animasi) & <main> overflow-x-hidden,
          jadi fixed/sticky di dalamnya tidak menempel ke layar */}
      {writable && chosen.length > 0 && createPortal(
        <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-[min(56rem,calc(100%-2rem))] -translate-x-1/2 lg:left-[calc(50%+9rem)] lg:w-[min(56rem,calc(100%-22rem))]">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 p-3 text-white shadow-2xl shadow-slate-900/30">
            <div className="mr-auto min-w-0 px-1">
              <p className="text-sm font-bold">{chosen.length} dipilih</p>
              <p className="text-[11px] text-white/60 tabular-nums">{formatRp(chosenTotal)} · di luar transfer</p>
            </div>
            <BulkButton icon={BriefcaseBusiness} disabled={syncing || chosenExpense.length === 0} onClick={() => markOffice(true)}
              title={chosenExpense.length === 0 ? "Pilih pengeluaran dulu" : undefined} accent>
              Ditanggung kantor
            </BulkButton>
            <BulkButton icon={Briefcase} disabled={syncing || chosenExpense.length === 0} onClick={() => markOffice(false)}>
              Bukan kantor
            </BulkButton>
            <BulkButton
              icon={Tag}
              disabled={syncing || !categoryType}
              title={chosenHasTransfer ? "Transfer tidak bisa diganti kategori" : !categoryType ? "Pilih transaksi yang jenisnya sama" : undefined}
              onClick={() => setCategoryModal(true)}
            >
              Ganti kategori
            </BulkButton>
            <BulkButton icon={Trash2} disabled={syncing} onClick={removeChosen} danger>
              Hapus
            </BulkButton>
            <button
              type="button"
              aria-label="Batalkan pilihan"
              onClick={() => setSelected(new Set())}
              className="flex size-9 items-center justify-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>,
        document.body
      )}

      <Modal isOpen={categoryModal} onClose={() => setCategoryModal(false)} title="Ganti kategori">
        {categoryType && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-600">
              {chosen.length} {categoryType === "expense" ? "pengeluaran" : "pemasukan"} akan dipindah ke kategori yang dipilih.
            </p>
            <CategorySelect categories={categories} type={categoryType} value={newCategory} onChange={setNewCategory} placeholder="Pilih kategori" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCategoryModal(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                Batal
              </button>
              <button
                type="button"
                disabled={!newCategory || syncing}
                onClick={saveCategory}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                Simpan
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function BulkButton({
  icon: Icon,
  children,
  onClick,
  disabled,
  title,
  accent,
  danger,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  accent?: boolean;
  danger?: boolean;
}) {
  const tone = accent
    ? "bg-sky-400 text-slate-950 hover:bg-sky-300"
    : danger
      ? "bg-white/5 text-rose-300 hover:bg-rose-500/20"
      : "bg-white/10 text-white hover:bg-white/20";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${tone}`}
    >
      <Icon className="size-3.5" />
      {children}
    </button>
  );
}

function Row({
  t,
  checked,
  onToggle,
  formatRp,
  coverage,
}: {
  t: Tx;
  checked: boolean;
  onToggle?: (on: boolean) => void;
  formatRp: (v: number) => string;
  coverage?: { covered: number; personal: number };
}) {
  const transfer = isTransferTx(t);
  const income = t.type === "income";
  const amountCls = transfer ? "text-slate-600" : income ? "text-emerald-600" : "text-rose-600";
  const sign = transfer ? "" : income ? "+" : "-";
  const iconCls = transfer ? "bg-slate-100 text-slate-600" : income ? "bg-emerald-100 text-emerald-600" : "bg-rose-100 text-rose-600";

  let officeBadge: React.ReactNode = null;
  if (t.reimbursable) {
    const over = !coverage || coverage.covered === 0;
    const partial = !!coverage && coverage.covered > 0 && coverage.personal > 0;
    officeBadge = (
      <span
        className={`flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9px] font-bold ${
          over || partial ? "border-amber-100 bg-amber-50 text-amber-700" : "border-sky-100 bg-sky-50 text-sky-700"
        }`}
      >
        <Briefcase className="size-2.5" />
        {over ? "Lewat limit · pribadi" : partial ? `Kantor · pribadi ${formatRp(coverage!.personal)}` : "Ditanggung kantor"}
      </span>
    );
  }

  const content = (
    <>
      {onToggle && (
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onToggle(e.target.checked)}
          className="mt-1 size-4 shrink-0 accent-emerald-600"
        />
      )}
      <span className={`hidden shrink-0 rounded-lg p-2 sm:block ${iconCls}`}>
        <CategoryIcon name={t.categoryName || "Transaksi"} className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-xs font-semibold text-slate-800">
          {t.subCategoryName || t.categoryName || "Transaksi"}
        </span>
        {t.description && <span className="mt-0.5 block break-words text-[11px] text-slate-500">{t.description}</span>}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500">
          {t.subCategoryName && <span>{t.categoryName}</span>}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{t.bankName}</span>
          {officeBadge}
          {!!t.discount && t.discount > 0 && (
            <span className="flex items-center gap-0.5 rounded border border-emerald-100 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600">
              <Percent className="size-2.5" /> Hemat {formatRp(t.discount)}
            </span>
          )}
        </span>
      </span>
      <span className={`shrink-0 whitespace-nowrap text-xs font-bold tabular-nums ${amountCls}`}>
        {sign}
        {formatRp(t.amount)}
      </span>
    </>
  );

  return (
    <li>
      {onToggle ? (
        <label
          className={`flex cursor-pointer items-start gap-3 px-4 py-3 transition ${checked ? "bg-emerald-50/60" : "hover:bg-slate-50/70"}`}
        >
          {content}
        </label>
      ) : (
        <div className="flex items-start gap-3 px-4 py-3">{content}</div>
      )}
    </li>
  );
}
