"use client";

import { motion } from "framer-motion";
import type { WalletSummary } from "@/lib/walletSummary";
import { Bar, CountUp, DetailButton, inView, palette, panel, rise, SectionTitle, stagger } from "./motionKit";

/** Ringkasan tiap dompet berdampingan; tampil di Dashboard saat filter "Semua" dan ada lebih dari satu dompet. */
export function WalletBreakdown({
  summaries,
  monthLabel,
  formatRp,
  hideNumbers,
  onPick,
}: {
  summaries: WalletSummary[];
  monthLabel: string;
  formatRp: (v: number) => string;
  hideNumbers: boolean;
  onPick: (wallet: string) => void;
}) {
  const totalAssets = summaries.reduce((s, w) => s + Math.max(0, w.totalAssets), 0);
  const signed = (v: number) => `${v > 0 && !hideNumbers ? "+" : ""}${formatRp(v)}`;

  return (
    <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
      <SectionTitle
        title="Per dompet"
        subtitle={`Total di atas dipecah per dompet, arus kas ${monthLabel}`}
        help="Tiap rekening masuk ke satu dompet (atur di Rekening Bank). Kripto dihitung ke dompet Pribadi. Transfer antar dompet tidak dihitung sebagai pemasukan atau pengeluaran. Klik Lihat dompet untuk membuka Dashboard dompet itu saja."
      />
      <motion.div
        variants={stagger()}
        {...inView}
        className={`grid grid-cols-1 divide-y divide-line-subtle md:divide-y-0 ${summaries.length >= 3 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2"} md:[&>*:not(:first-child)]:border-l md:[&>*]:border-line-subtle`}
      >
        {summaries.map((w, i) => {
          const color = palette[i % palette.length];
          const share = totalAssets > 0 ? Math.round((Math.max(0, w.totalAssets) / totalAssets) * 100) : 0;
          return (
            <motion.div key={w.name} variants={rise} className="flex min-w-0 flex-col py-4 first:pt-0 last:pb-0 md:px-5 md:py-0 md:first:pl-0 md:last:pr-0">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
                  {w.name}
                  <span className="ml-1.5 font-normal text-fg-muted">{w.accountCount} akun</span>
                </p>
                <DetailButton onClick={() => onPick(w.name)}>Buka dompet</DetailButton>
              </div>

              <p className="mt-3 text-xs text-fg-muted">Kekayaan bersih</p>
              <p className={`mt-0.5 truncate text-2xl font-medium tabular-nums ${w.netWorth < 0 ? "text-danger" : "text-fg"}`}>
                <CountUp value={w.netWorth} format={formatRp} />
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Bar value={hideNumbers ? 0 : share} color={color} className="h-1.5 flex-1" delay={0.05 * i} />
                <span className="shrink-0 text-xs tabular-nums text-fg-muted">{hideNumbers ? "••%" : `${share}%`} aset</span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div className="min-w-0">
                  <dt className="text-xs text-fg-muted">Aset</dt>
                  <dd className="truncate font-medium tabular-nums text-fg">{formatRp(w.totalAssets)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-fg-muted">Hutang kartu</dt>
                  <dd className="truncate font-medium tabular-nums text-fg">{w.cardDebt > 0 ? formatRp(w.cardDebt) : "–"}</dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-line-subtle pt-3">
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs text-fg-muted">Masuk</dt>
                    <dd className="truncate font-medium tabular-nums text-fg">{formatRp(w.income + w.reimburse)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-fg-muted">Keluar</dt>
                    <dd className="truncate font-medium tabular-nums text-fg">{formatRp(w.expense)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-fg-muted">Arus kas</dt>
                    <dd className={`truncate font-medium tabular-nums ${w.cashflow >= 0 ? "text-success" : "text-danger"}`}>
                      {signed(w.cashflow)}
                    </dd>
                  </div>
                </dl>
                {w.reimburse > 0 && (
                  <p className="mt-1.5 text-xs text-fg-muted">Masuk termasuk reimburse kantor {formatRp(w.reimburse)}</p>
                )}
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </motion.section>
  );
}
