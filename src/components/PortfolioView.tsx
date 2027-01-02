"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAppState } from "@/hooks/useAppState";
import { InvestmentPanel } from "./portfolio/InvestmentPanel";
import { DepositPanel } from "./portfolio/DepositPanel";
import SegmentedControl from "./arc/segmented-control/segmented-control";
import { buildHolding, daysToDue, summarize, type InvestmentKind } from "@/lib/investments";
import { daysBetween, toYmdLocal } from "@/lib/deposits";

const PORTFOLIO_TABS = [
  { value: "stock", label: "Saham" },
  { value: "crypto", label: "Kripto" },
  { value: "deposit", label: "Deposito" },
] as const;
type PortfolioTab = (typeof PORTFOLIO_TABS)[number]["value"];

/** Portofolio: saham, kripto (harga otomatis) dan deposito. */
export function PortfolioView() {
  const { investments, investmentPlans, deposits, formatRp, refreshInvestmentPrices } = useAppState();
  // Dibuka dari notifikasi beli rutin: langsung ke jenis aset yang jatuh tempo
  const [tab, setTab] = useState<PortfolioTab>(() => {
    const plan = investmentPlans.find((p) => p.active && daysToDue(p.next_due) <= 0);
    if (plan) return plan.kind;
    const today = toYmdLocal(new Date());
    return deposits.some((d) => d.status === "active" && daysBetween(today, d.maturity_date) <= 7) ? "deposit" : "stock";
  });

  // Saat menu dibuka: segarkan harga yang sudah lewat 15 menit (tanpa memaksa)
  const refreshedRef = useRef(false);
  useEffect(() => {
    if (refreshedRef.current || investments.length === 0) return;
    refreshedRef.current = true;
    refreshInvestmentPrices(false);
  }, [investments.length, refreshInvestmentPrices]);

  const totals = useMemo(() => {
    const value = (kind: InvestmentKind) => {
      const list = [];
      for (const a of investments.filter((x) => x.kind === kind)) {
        try {
          list.push(buildHolding(a));
        } catch {
          /* data tidak konsisten: diabaikan di ringkasan */
        }
      }
      return summarize(list).value;
    };
    const stock = value("stock");
    const crypto = value("crypto");
    const deposit = deposits.filter((d) => d.status === "active").reduce((s, d) => s + (Number(d.amount) || 0), 0);
    return { stock, crypto, deposit, total: stock + crypto + deposit };
  }, [investments, deposits]);

  const parts = [
    { key: "stock", label: "Saham", value: totals.stock, color: "var(--series-1)" },
    { key: "crypto", label: "Kripto", value: totals.crypto, color: "var(--series-2)" },
    { key: "deposit", label: "Deposito", value: totals.deposit, color: "var(--series-3)" },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-medium leading-[var(--leading-display)] tracking-[var(--tracking-display)] text-fg">Portofolio</h1>
          <p className="mt-1 text-sm text-fg-secondary">Total investasi {formatRp(totals.total)}</p>
        </div>
        <SegmentedControl label="Jenis portofolio" value={tab} onValueChange={(v) => setTab(v as PortfolioTab)} options={PORTFOLIO_TABS.map((t) => ({ ...t }))} />
      </header>

      {totals.total > 0 && (
        <div>
          <div className="flex h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            {parts.map((p) => (p.value > 0 ? <span key={p.key} style={{ width: `${(p.value / totals.total) * 100}%`, background: p.color }} /> : null))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg-secondary">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ background: p.color }} />
                {p.label} {Math.round((p.value / totals.total) * 100)}%
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "deposit" ? <DepositPanel /> : <InvestmentPanel key={tab} kind={tab} />}
    </div>
  );
}
