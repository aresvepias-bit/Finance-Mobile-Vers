"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ChevronDown, ChevronLeft, ChevronRight, Printer, Search, TrendingDown, TrendingUp, X } from "lucide-react";
import { useAppState, useWalletScope } from "@/hooks/useAppState";
import { WalletSwitcher } from "./ui/WalletSwitcher";
import { CategoryIcon } from "./ui/categoryVisuals";
import { isReimburseTransaction, SYSTEM_CATEGORY_NAMES } from "@/lib/categories";
import { Bar, CountUp, Help, inView, palette, rise, stagger } from "./dashboard/motionKit";

interface Tx {
  id: string;
  type: string;
  date?: string;
  amount: number | string;
  description?: string;
  categoryName?: string | null;
  category?: string | null;
  subCategoryName?: string | null;
  discount?: number;
}

interface Group {
  name: string;
  amount: number;
  txs: Tx[];
  prev: number;
  subs: { name: string; amount: number }[];
}

type Kind = "expense" | "income";

function shiftMonth(period: string, by: number) {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthName(period: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", opts);
}

const currentPeriod = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const isTransfer = (t: Tx) => SYSTEM_CATEGORY_NAMES.includes(t.categoryName || t.category || "");

export function ReportView() {
  const { formatRp, hideNumbers } = useAppState();
  const { transactions: rawTransactions, walletFilter } = useWalletScope();
  const transactions = rawTransactions as Tx[];

  const [period, setPeriod] = useState(currentPeriod);
  const [kind, setKind] = useState<Kind>("expense");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const report = useMemo(() => {
    const prevKey = shiftMonth(period, -1);
    const q = search.trim().toLowerCase();
    const match = (t: Tx) =>
      !q || `${t.description ?? ""} ${t.categoryName ?? ""} ${t.subCategoryName ?? ""}`.toLowerCase().includes(q);

    let income = 0;
    let reimburse = 0;
    let expense = 0;
    const groups: Record<Kind, Map<string, Group>> = { expense: new Map(), income: new Map() };
    const prev: Record<Kind, Map<string, number>> = { expense: new Map(), income: new Map() };
    let prevTotal = 0;

    for (const t of transactions) {
      if (isTransfer(t)) continue;
      const month = t.date?.slice(0, 7);
      const amt = Number(t.amount) || 0;
      const cat = t.categoryName || t.category || "Lainnya";
      const k: Kind | null = isReimburseTransaction(t) ? null : t.type === "income" ? "income" : t.type === "expense" ? "expense" : null;

      if (month === prevKey) {
        if (k) {
          prev[k].set(cat, (prev[k].get(cat) || 0) + amt);
          prevTotal += amt;
        }
        continue;
      }
      if (month !== period) continue;

      // Angka ringkasan tidak terpengaruh pencarian
      if (isReimburseTransaction(t)) reimburse += amt;
      else if (k === "income") income += amt;
      else if (k === "expense") expense += amt;

      if (!k || !match(t)) continue;
      const g = groups[k].get(cat) ?? { name: cat, amount: 0, txs: [], prev: 0, subs: [] };
      g.amount += amt;
      g.txs.push(t);
      groups[k].set(cat, g);
    }

    const finish = (k: Kind) =>
      [...groups[k].values()]
        .map((g) => {
          const subMap = new Map<string, number>();
          for (const t of g.txs) {
            const s = t.subCategoryName || "Umum";
            subMap.set(s, (subMap.get(s) || 0) + (Number(t.amount) || 0));
          }
          return {
            ...g,
            prev: prev[k].get(g.name) || 0,
            subs: [...subMap.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
            txs: [...g.txs].sort((a, b) => (b.date || "").localeCompare(a.date || "") || (Number(b.amount) || 0) - (Number(a.amount) || 0)),
          };
        })
        .sort((a, b) => b.amount - a.amount);

    const cashflow = income + reimburse - expense;
    return {
      income,
      reimburse,
      expense,
      cashflow,
      savingRate: income > 0 ? Math.round((cashflow / income) * 100) : null,
      usedPct: income + reimburse > 0 ? (expense / (income + reimburse)) * 100 : null,
      lists: { expense: finish("expense"), income: finish("income") } as Record<Kind, Group[]>,
      hasPrev: prevTotal > 0,
      prevName: monthName(prevKey, { month: "long" }),
    };
  }, [transactions, period, search]);

  const pct = (v: number) => (hideNumbers ? "••%" : `${Math.round(v)}%`);
  const isCurrent = period === currentPeriod();

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-5 print:space-y-4">
        <WalletSwitcher className="print:hidden" />

        {/* Header */}
        <motion.header variants={rise} initial="hidden" animate="show" className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">
              Laporan kategori{walletFilter !== "all" ? ` · Dompet ${walletFilter}` : ""}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{monthName(period)}</h1>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            {!isCurrent && (
              <button
                type="button"
                onClick={() => setPeriod(currentPeriod())}
                className="h-10 rounded-xl px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
              >
                Bulan ini
              </button>
            )}
            <div className="flex h-10 items-center rounded-xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => setPeriod((p) => shiftMonth(p, -1))}
                className="flex h-full w-10 items-center justify-center rounded-l-xl text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="min-w-28 px-1 text-center text-xs font-semibold text-slate-700">
                {monthName(period, { month: "short", year: "numeric" })}
              </span>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => setPeriod((p) => shiftMonth(p, 1))}
                className="flex h-full w-10 items-center justify-center rounded-r-xl text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            <button
              type="button"
              aria-label="Cetak laporan"
              title="Cetak laporan"
              onClick={() => window.print()}
              className="flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Printer className="size-4" />
            </button>
          </div>
        </motion.header>

        {/* Ringkasan */}
        <motion.section
          variants={stagger(0.06)}
          initial="hidden"
          animate="show"
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4 lg:divide-x lg:divide-slate-100">
            <Stat label="Pemasukan" tone="text-slate-900" note={report.reimburse > 0 ? `+ reimburse ${formatRp(report.reimburse)}` : undefined}>
              <CountUp value={report.income} format={formatRp} />
            </Stat>
            <Stat label="Pengeluaran" tone="text-rose-600" className="lg:pl-6">
              <CountUp value={report.expense} format={formatRp} />
            </Stat>
            <Stat label="Selisih" tone={report.cashflow >= 0 ? "text-emerald-700" : "text-rose-600"} className="lg:pl-6"
              help="Pemasukan + reimburse kantor − pengeluaran. Transfer antar rekening tidak dihitung.">
              <CountUp value={report.cashflow} format={(v) => `${v > 0 && !hideNumbers ? "+" : ""}${formatRp(v)}`} />
            </Stat>
            <Stat label="Rasio menabung" tone="text-slate-900" className="lg:pl-6" help="Selisih dibagi pemasukan (di luar reimburse).">
              {report.savingRate == null ? "—" : pct(report.savingRate)}
            </Stat>
          </div>
          {report.usedPct != null && (
            <motion.div variants={rise} className="mt-5">
              <div className="mb-1.5 flex justify-between text-[11px] text-slate-500">
                <span>Terpakai dari uang masuk</span>
                <span className={`font-semibold tabular-nums ${report.usedPct > 100 ? "text-rose-600" : "text-slate-700"}`}>
                  {report.usedPct > 100 && !hideNumbers ? "lebih dari 100%" : pct(report.usedPct)}
                </span>
              </div>
              <Bar
                value={hideNumbers ? 0 : Math.min(100, report.usedPct)}
                color={report.usedPct > 100 ? "#f43f5e" : report.usedPct > 80 ? "#f59e0b" : "#10b981"}
                className="h-2"
              />
            </motion.div>
          )}
        </motion.section>

        {/* Kontrol daftar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex w-fit rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Jenis kategori">
            {(["expense", "income"] as Kind[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => {
                  setKind(k);
                  setOpen(null);
                }}
                className="relative flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors"
              >
                {kind === k && (
                  <motion.span layoutId="report-kind" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ duration: 0.25 }} />
                )}
                <span className={`relative flex items-center gap-1.5 ${kind === k ? "text-slate-900" : "text-slate-500"}`}>
                  {k === "expense" ? <TrendingDown className="size-3.5" /> : <TrendingUp className="size-3.5" />}
                  {k === "expense" ? "Pengeluaran" : "Pemasukan"}
                  <span className="text-slate-400">{report.lists[k].length}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari keterangan atau kategori..."
              aria-label="Cari transaksi"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
            {search && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Daftar kategori (saat cetak: dua-duanya tampil) */}
        {(["expense", "income"] as Kind[]).map((k) => (
          <CategoryList
            key={`${k}-${period}`}
            kind={k}
            hidden={k !== kind}
            groups={report.lists[k]}
            open={open}
            setOpen={setOpen}
            formatRp={formatRp}
            pct={pct}
            hasPrev={report.hasPrev}
            prevName={report.prevName}
            searching={!!search.trim()}
          />
        ))}
      </div>
    </MotionConfig>
  );
}

function Stat({
  label,
  tone,
  note,
  help,
  className = "",
  children,
}: {
  label: string;
  tone: string;
  note?: string;
  help?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div variants={rise} className={`min-w-0 ${className}`}>
      <p className="flex h-6 items-center gap-1 text-xs text-slate-500">
        {label}
        {help && <Help label={label}>{help}</Help>}
      </p>
      <p className={`mt-0.5 truncate text-lg font-semibold tabular-nums sm:text-2xl ${tone}`}>{children}</p>
      {note && <p className="mt-0.5 truncate text-[11px] text-emerald-700">{note}</p>}
    </motion.div>
  );
}

function CategoryList({
  kind,
  hidden,
  groups,
  open,
  setOpen,
  formatRp,
  pct,
  hasPrev,
  prevName,
  searching,
}: {
  kind: Kind;
  hidden: boolean;
  groups: Group[];
  open: string | null;
  setOpen: (v: string | null) => void;
  formatRp: (v: number) => string;
  pct: (v: number) => string;
  hasPrev: boolean;
  prevName: string;
  searching: boolean;
}) {
  const total = groups.reduce((s, g) => s + g.amount, 0);
  const label = kind === "expense" ? "Pengeluaran" : "Pemasukan";
  const sign = kind === "expense" ? "-" : "+";

  return (
    <section className={`rounded-2xl border border-slate-200/80 bg-white shadow-sm ${hidden ? "hidden print:block" : ""}`}>
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <h2 className="text-sm font-semibold text-slate-900">
          {label} per kategori
          {searching && <span className="ml-2 text-xs font-normal text-slate-400">hasil pencarian</span>}
        </h2>
        <span className="text-xs font-semibold tabular-nums text-slate-500">{formatRp(total)}</span>
      </div>

      {groups.length === 0 ? (
        <p className="px-5 py-12 text-center text-xs text-slate-400">
          {searching ? "Tidak ada transaksi yang cocok." : `Belum ada ${label.toLowerCase()} di bulan ini.`}
        </p>
      ) : (
        <motion.ul variants={stagger(0.04)} {...inView} className="divide-y divide-slate-100">
          {groups.map((g, i) => {
            const id = `${kind}:${g.name}`;
            const isOpen = open === id;
            const share = total > 0 ? (g.amount / total) * 100 : 0;
            const color = palette[i % palette.length];
            const delta = g.prev > 0 ? ((g.amount - g.prev) / g.prev) * 100 : null;
            // Pengeluaran naik = merah; pemasukan naik = hijau
            const good = delta != null && (kind === "expense" ? delta < 0 : delta > 0);
            return (
              <motion.li key={id} variants={rise}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : id)}
                  className={`flex w-full items-center gap-3 px-5 py-3 text-left transition-colors focus-visible:bg-slate-50 focus-visible:outline-none ${
                    isOpen ? "bg-slate-50" : "hover:bg-slate-50/70"
                  }`}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1f`, color }}>
                    <CategoryIcon name={g.name} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-[13px] font-medium text-slate-800">
                        {g.name}
                        <span className="ml-1.5 hidden text-[11px] font-normal text-slate-400 sm:inline">· {g.txs.length} transaksi</span>
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-slate-900">{formatRp(g.amount)}</span>
                    </span>
                    <span className="mt-1.5 flex items-center gap-3">
                      <Bar value={share} color={color} className="h-1.5 flex-1" delay={0.05 + Math.min(i, 10) * 0.04} />
                      <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-slate-400">{pct(share)}</span>
                    </span>
                    {hasPrev && (
                      <span className="mt-1 flex text-[11px]">
                        <span className={delta == null ? "text-sky-600" : good ? "text-emerald-600" : "text-rose-600"}>
                          {delta == null
                            ? `baru, tidak ada di ${prevName}`
                            : Math.abs(delta) < 1
                              ? `sama dengan ${prevName}`
                              : `${delta > 0 ? "▲" : "▼"} ${pct(Math.abs(delta))} vs ${prevName}`}
                        </span>
                      </span>
                    )}
                  </span>
                  <ChevronDown className={`size-4 shrink-0 text-slate-400 transition-transform print:hidden ${isOpen ? "rotate-180" : ""}`} />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden bg-slate-50"
                    >
                      <div className="space-y-4 px-5 pb-4 sm:pl-[4.25rem]">
                        {g.subs.length > 1 && (
                          <div className="flex flex-wrap gap-1.5">
                            {g.subs.map((s) => (
                              <span key={s.name} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">
                                {s.name} <span className="font-semibold tabular-nums text-slate-800">{formatRp(s.amount)}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <ul className="max-h-72 divide-y divide-slate-200/70 overflow-y-auto rounded-xl border border-slate-200 bg-white custom-scrollbar">
                          {g.txs.map((t) => (
                            <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                              <span className="min-w-0">
                                <span className="block truncate font-medium text-slate-700">
                                  {t.description || t.subCategoryName || "Tanpa keterangan"}
                                </span>
                                <span className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-slate-400">
                                  {t.date && (
                                    <span className="tabular-nums">
                                      {new Date(`${t.date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}
                                    </span>
                                  )}
                                  {t.subCategoryName && t.subCategoryName !== t.description && <span>{t.subCategoryName}</span>}
                                  {!!t.discount && t.discount > 0 && <span className="text-emerald-600">hemat {formatRp(t.discount)}</span>}
                                </span>
                              </span>
                              <span className={`shrink-0 font-semibold tabular-nums ${kind === "expense" ? "text-rose-600" : "text-emerald-700"}`}>
                                {sign}
                                {formatRp(Number(t.amount) || 0)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </section>
  );
}
