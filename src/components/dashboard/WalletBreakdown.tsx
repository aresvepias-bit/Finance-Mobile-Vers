"use client";

import { motion } from "framer-motion";
import { WalletCards } from "lucide-react";
import type { WalletSummary } from "@/lib/walletSummary";
import { accents, Bar, CountUp, DetailButton, inView, panel, rise, SectionTitle, stagger, type Tone } from "./motionKit";

const WALLET_TONES: Tone[] = ["emerald", "sky", "amber", "blue", "rose"];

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
        icon={WalletCards}
        title="Per dompet"
        subtitle={`Total di atas dipecah per dompet · arus kas ${monthLabel}`}
        help="Tiap rekening masuk ke satu dompet (atur di Rekening Bank). Kripto dihitung ke dompet Pribadi. Transfer antar dompet tidak dihitung sebagai pemasukan atau pengeluaran. Klik Lihat dompet untuk membuka Dashboard dompet itu saja."
      />
      <motion.div
        variants={stagger(0.08)}
        {...inView}
        className={`grid grid-cols-1 gap-4 ${summaries.length >= 3 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2"}`}
      >
        {summaries.map((w, i) => {
          const tone = WALLET_TONES[i % WALLET_TONES.length];
          const share = totalAssets > 0 ? Math.round((Math.max(0, w.totalAssets) / totalAssets) * 100) : 0;
          return (
            <motion.div key={w.name} variants={rise} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: accents[tone] }} />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                  {w.name}
                  <span className="ml-1.5 font-normal text-slate-400">· {w.accountCount} akun</span>
                </p>
                <DetailButton onClick={() => onPick(w.name)}>Lihat dompet</DetailButton>
              </div>

              <p className="mt-3 text-xs text-slate-500">Kekayaan bersih</p>
              <p className={`mt-0.5 truncate text-2xl font-semibold tabular-nums ${w.netWorth < 0 ? "text-rose-600" : "text-slate-900"}`}>
                <CountUp value={w.netWorth} format={formatRp} />
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Bar value={hideNumbers ? 0 : share} color={accents[tone]} className="h-1.5 flex-1" delay={0.1 * i} />
                <span className="shrink-0 text-[11px] tabular-nums text-slate-500">{hideNumbers ? "••%" : `${share}%`} aset</span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div className="min-w-0">
                  <dt className="text-slate-500">Aset</dt>
                  <dd className="truncate font-semibold tabular-nums text-slate-800">{formatRp(w.totalAssets)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-500">Hutang kartu</dt>
                  <dd className={`truncate font-semibold tabular-nums ${w.cardDebt > 0 ? "text-amber-700" : "text-slate-800"}`}>
                    {w.cardDebt > 0 ? formatRp(w.cardDebt) : "—"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-slate-200 pt-3">
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <dt className="text-slate-500">Masuk</dt>
                    <dd className="truncate font-semibold tabular-nums text-emerald-700">{formatRp(w.income + w.reimburse)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Keluar</dt>
                    <dd className="truncate font-semibold tabular-nums text-rose-600">{formatRp(w.expense)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Arus kas</dt>
                    <dd className={`truncate font-semibold tabular-nums ${w.cashflow >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {signed(w.cashflow)}
                    </dd>
                  </div>
                </dl>
                {w.reimburse > 0 && (
                  <p className="mt-1.5 text-[11px] text-slate-400">Masuk termasuk reimburse kantor {formatRp(w.reimburse)}</p>
                )}
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </motion.section>
  );
}
