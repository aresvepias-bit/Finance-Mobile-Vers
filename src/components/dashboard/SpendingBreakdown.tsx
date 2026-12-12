"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, PieChart, TrendingDown, TrendingUp } from "lucide-react";
import { CategoryIcon } from "@/components/ui/categoryVisuals";
import { SYSTEM_CATEGORY_NAMES } from "@/lib/categories";
import { Bar, CountUp, DetailButton, Donut, Empty, inView, palette, panel, rise, SectionTitle, stagger } from "./motionKit";

interface TxLike {
  id: string;
  type: string;
  date?: string;
  amount: number | string;
  description?: string;
  categoryName?: string | null;
  category?: string | null;
  subCategoryName?: string | null;
}

interface CatRow {
  name: string;
  amount: number;
  count: number;
  prev: number;
  top: TxLike[];
  /** Untuk baris "Lainnya": kategori yang digabung */
  children?: { name: string; amount: number }[];
}

const TOP_N = 5;

function prevMonthKey(period: string) {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function isSpend(t: TxLike) {
  return t.type === "expense" && !SYSTEM_CATEGORY_NAMES.includes(t.categoryName || t.category || "");
}

/** "Ke mana uang lo pergi": donut + daftar kategori interaktif dengan perbandingan bulan lalu. */
export function SpendingBreakdown({
  transactions,
  period,
  monthLabel,
  formatRp,
  hideNumbers,
  onSwitchTab,
  className = "",
}: {
  transactions: TxLike[];
  period: string; // YYYY-MM
  monthLabel: string;
  formatRp: (v: number) => string;
  hideNumbers: boolean;
  onSwitchTab: (tab: string) => void;
  className?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const active = hover ?? open;

  const data = useMemo(() => {
    const prevKey = prevMonthKey(period);
    const cur = new Map<string, { amount: number; count: number; txs: TxLike[] }>();
    const prev = new Map<string, number>();
    let total = 0;
    let prevTotal = 0;

    for (const t of transactions) {
      if (!isSpend(t)) continue;
      const month = t.date?.slice(0, 7);
      const name = t.categoryName || t.category || "Lainnya";
      const amt = Number(t.amount) || 0;
      if (month === period) {
        const row = cur.get(name) ?? { amount: 0, count: 0, txs: [] };
        row.amount += amt;
        row.count++;
        row.txs.push(t);
        cur.set(name, row);
        total += amt;
      } else if (month === prevKey) {
        prev.set(name, (prev.get(name) || 0) + amt);
        prevTotal += amt;
      }
    }

    const sorted: CatRow[] = [...cur.entries()]
      .map(([name, r]) => ({
        name,
        amount: r.amount,
        count: r.count,
        prev: prev.get(name) || 0,
        top: [...r.txs].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0)).slice(0, 3),
      }))
      .sort((a, b) => b.amount - a.amount);

    const rows = sorted.slice(0, TOP_N);
    const rest = sorted.slice(TOP_N);
    if (rest.length > 0) {
      rows.push({
        name: `Lainnya (${rest.length} kategori)`,
        amount: rest.reduce((s, x) => s + x.amount, 0),
        count: rest.reduce((s, x) => s + x.count, 0),
        prev: rest.reduce((s, x) => s + x.prev, 0),
        top: [],
        children: rest.map((x) => ({ name: x.name, amount: x.amount })),
      });
    }
    return { rows, total, prevTotal, categoryCount: sorted.length, prevLabel: prevKey };
  }, [transactions, period]);

  const prevMonthName = new Date(`${data.prevLabel}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long" });
  const pct = (v: number) => (hideNumbers ? "••%" : `${Math.round(v)}%`);
  const color = (i: number) => palette[i % palette.length];
  const totalDelta = data.prevTotal > 0 ? ((data.total - data.prevTotal) / data.prevTotal) * 100 : null;
  const top = data.rows[0];
  const activeRow = active != null ? data.rows[active] : null;

  return (
    <motion.section variants={rise} {...inView} className={`${panel} group/section p-5 sm:p-6 ${className}`}>
      <SectionTitle
        icon={PieChart}
        title="Ke mana uang lo pergi"
        subtitle={`Komposisi pengeluaran ${monthLabel}`}
        help={`Pengeluaran bulan terpilih per kategori (tanpa transfer). Lima terbesar ditampilkan, sisanya digabung jadi Lainnya. Panah membandingkan dengan ${prevMonthName}. Arahkan atau klik kategori untuk melihat transaksi terbesarnya.`}
        action={<DetailButton onClick={() => onSwitchTab("report")}>Laporan</DetailButton>}
      />

      {hideNumbers ? (
        <Empty>Nominal sedang disembunyikan. Tekan ikon mata untuk menampilkan grafik.</Empty>
      ) : data.rows.length === 0 ? (
        <Empty>Belum ada pengeluaran tercatat di bulan ini.</Empty>
      ) : (
        <>
          {/* Kalimat ringkas: kategori terbesar + total vs bulan lalu */}
          <motion.div
            variants={rise}
            className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-100 bg-gradient-to-r from-slate-50 to-white px-4 py-3 text-xs text-slate-600"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${color(0)}1f`, color: color(0) }}
              >
                <CategoryIcon name={top.name} className="size-3.5" />
              </span>
              <span>
                <span className="font-semibold text-slate-900">{top.name}</span> makan{" "}
                <span className="font-semibold text-slate-900">{pct((top.amount / data.total) * 100)}</span> pengeluaran lo
              </span>
            </span>
            {totalDelta != null && (
              <DeltaPill delta={totalDelta} hide={hideNumbers} suffix={`total vs ${prevMonthName}`} />
            )}
          </motion.div>

          <div className="flex flex-col items-center gap-8 md:flex-row md:items-start">
            <div className="md:sticky md:top-6">
              <Donut
                size={196}
                thickness={20}
                activeIndex={active}
                onHover={setHover}
                onSelect={(i) => setOpen((o) => (o === i ? null : i))}
                slices={data.rows.map((r, i) => ({ label: r.name, value: r.amount, color: color(i) }))}
              >
                <AnimatePresence mode="wait">
                  {activeRow ? (
                    <motion.div
                      key={activeRow.name}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18 }}
                      className="flex flex-col items-center"
                    >
                      <span className="max-w-[8.5rem] truncate text-[10px] font-semibold uppercase tracking-wider" style={{ color: color(active!) }}>
                        {activeRow.name}
                      </span>
                      <span className="mt-0.5 max-w-[9rem] truncate text-base font-semibold tabular-nums text-slate-900">
                        {formatRp(activeRow.amount)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {pct((activeRow.amount / data.total) * 100)} · {activeRow.count} transaksi
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="total"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.18 }}
                      className="flex flex-col items-center"
                    >
                      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Total</span>
                      <span className="mt-0.5 max-w-[9rem] truncate text-base font-semibold tabular-nums text-slate-900">
                        <CountUp value={data.total} format={formatRp} />
                      </span>
                      <span className="text-[10px] text-slate-400">{data.categoryCount} kategori</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </Donut>
            </div>

            <motion.ul variants={stagger(0.06)} {...inView} className="w-full min-w-0 flex-1 space-y-1">
              {data.rows.map((row, i) => {
                const share = data.total > 0 ? (row.amount / data.total) * 100 : 0;
                const delta = row.prev > 0 ? ((row.amount - row.prev) / row.prev) * 100 : null;
                const isOpen = open === i;
                const dim = active != null && active !== i;
                return (
                  <motion.li
                    key={row.name}
                    variants={rise}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    className={`rounded-xl transition-[background-color,opacity] duration-200 ${dim ? "opacity-45" : ""} ${isOpen ? "bg-slate-50 ring-1 ring-slate-100" : "hover:bg-slate-50/70"}`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpen(isOpen ? null : i)}
                      className="w-full rounded-xl px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-emerald-500"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: `${color(i)}1f`, color: color(i) }}
                        >
                          <CategoryIcon name={row.children ? "Lainnya" : row.name} className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-3 text-xs">
                            <span className="min-w-0 truncate font-medium text-slate-700">{row.name}</span>
                            <span className="shrink-0 tabular-nums">
                              <span className="font-semibold text-slate-900">{formatRp(row.amount)}</span>
                              <span className="ml-1.5 text-slate-400">{pct(share)}</span>
                            </span>
                          </span>
                          <span className="mt-1.5 flex items-center gap-2">
                            <Bar value={share} color={color(i)} className="h-1.5 flex-1" delay={0.1 + Math.min(i, 8) * 0.06} />
                            <span className={`flex shrink-0 items-center justify-end gap-1 text-[10px] ${data.prevTotal > 0 ? "w-[5.5rem]" : ""}`}>
                              {/* Perbandingan hanya bila bulan lalu ada pengeluaran tercatat */}
                              {data.prevTotal > 0 &&
                                (delta != null ? (
                                  <DeltaPill delta={delta} hide={hideNumbers} compact />
                                ) : (
                                  <span className="rounded-full bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-700">baru</span>
                                ))}
                              <ChevronDown className={`size-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                            </span>
                          </span>
                        </span>
                      </div>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25 }}
                          className="overflow-hidden"
                        >
                          <div className="px-3 pb-3 pl-14">
                            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              {row.children ? "Kategori di dalamnya" : `Terbesar dari ${row.count} transaksi`}
                              {row.prev > 0 && ` · ${prevMonthName} ${formatRp(row.prev)}`}
                            </p>
                            <ul className="space-y-1">
                              {(row.children
                                ? row.children.map((c) => ({ key: c.name, label: c.name, sub: "", amount: c.amount }))
                                : row.top.map((t) => ({
                                    key: t.id,
                                    label: t.description || t.subCategoryName || row.name,
                                    sub: t.date
                                      ? new Date(`${t.date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })
                                      : "",
                                    amount: Number(t.amount) || 0,
                                  }))
                              ).map((item) => (
                                <li key={item.key} className="flex items-baseline justify-between gap-3 text-xs">
                                  <span className="min-w-0 truncate text-slate-600">
                                    {item.sub && <span className="mr-1.5 text-slate-400 tabular-nums">{item.sub}</span>}
                                    {item.label}
                                  </span>
                                  <span className="shrink-0 font-semibold tabular-nums text-slate-800">{formatRp(item.amount)}</span>
                                </li>
                              ))}
                            </ul>
                            <button
                              type="button"
                              onClick={() => onSwitchTab("history")}
                              className="mt-2 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
                            >
                              Lihat semua di Riwayat Transaksi →
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.li>
                );
              })}
            </motion.ul>
          </div>
        </>
      )}
    </motion.section>
  );
}

/** Naik = merah (pengeluaran bertambah), turun = hijau. */
function DeltaPill({ delta, hide, suffix, compact }: { delta: number; hide: boolean; suffix?: string; compact?: boolean }) {
  const up = delta > 0;
  const flat = Math.abs(delta) < 1;
  const Icon = up ? TrendingUp : TrendingDown;
  const tone = flat ? "bg-slate-100 text-slate-500" : up ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-700";
  const value = hide ? "••%" : `${Math.abs(Math.round(delta))}%`;
  return (
    <span
      title={suffix ? undefined : "Dibanding bulan lalu"}
      className={`inline-flex items-center gap-0.5 rounded-full font-semibold tabular-nums ${tone} ${compact ? "px-1.5 py-0.5" : "px-2 py-1 text-[11px]"}`}
    >
      {!flat && <Icon className={compact ? "size-2.5" : "size-3"} />}
      {flat ? "sama" : value}
      {suffix && <span className="ml-0.5 font-medium">{suffix}</span>}
    </span>
  );
}
