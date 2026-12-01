"use client";

import React from "react";
import { ArrowUpRight, CreditCard, Edit2, Nfc, Trash2 } from "lucide-react";
import { AccountBrandIcon } from "./AccountBrandIcon";

interface AccountCardProps {
  bank: { id: string; name: string; account_number?: string; account_type: string; currentBalance: number };
  typeLabel: string;
  renderAmount: (value: number) => React.ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  editable?: boolean;
}

export function AccountCard({ bank, typeLabel, renderAmount, onEdit, onDelete, editable = true }: AccountCardProps) {
  const balance = Number(bank.currentBalance) || 0;
  const isDebt = bank.account_type === "credit_card" || bank.account_type === "paylater";
  const number = bank.account_number && bank.account_number !== "-" ? String(bank.account_number) : "";

  const palettes = [
    { background: "linear-gradient(125deg, #263d35, #142820 75%)", glow: "#a5dfba" },
    { background: "linear-gradient(125deg, #384c64, #1e2b3d 75%)", glow: "#acc8f0" },
    { background: "linear-gradient(125deg, #605044, #332a24 75%)", glow: "#e9cda4" },
  ];
  const paletteIndex = Array.from(bank.name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % palettes.length;
  const palette = isDebt ? { background: "linear-gradient(125deg, #39363e, #1d1c22 75%)", glow: "#d5bfdc" } : palettes[paletteIndex];

  return (
    <article className="group min-w-0 overflow-hidden rounded-[24px] border border-slate-200/70 bg-white shadow-[0_8px_24px_-18px_rgba(24,40,32,0.35)] transition-shadow hover:shadow-[0_16px_32px_-18px_rgba(24,40,32,0.4)]">
      <div className="relative isolate min-h-56 overflow-hidden p-5 text-white sm:p-6" style={{ background: palette.background }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 size-64 rounded-full opacity-15 blur-3xl" style={{ background: palette.glow }} />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -right-20 -z-10 size-80 rounded-full border border-white/10 shadow-[0_0_0_28px_rgba(255,255,255,0.025),0_0_0_56px_rgba(255,255,255,0.025)]" />
        <div className="flex items-start gap-3">
          <AccountBrandIcon name={bank.name} type={bank.account_type} />
          <div className="min-w-0 flex-1"><h3 title={bank.name} className="truncate text-base font-semibold tracking-tight">{bank.name}</h3><p className="mt-1 truncate text-xs text-white/60">{typeLabel}</p></div>
          <Nfc aria-hidden="true" className="mt-1 size-5 text-white/50" />
        </div>
        <div className="mt-7 flex items-center gap-3"><CreditCard aria-hidden="true" className="size-6 text-white/45" /><p className="font-mono text-xs tracking-[0.2em] text-white/70">{number ? `\u2022\u2022\u2022\u2022 ${number.slice(-4)}` : "Tanpa nomor"}</p></div>
        <div className="mt-6"><p className="text-[10px] font-medium uppercase tracking-[0.16em] text-white/55">{isDebt ? "Saldo kartu / paylater" : "Saldo tersedia"}</p><p className={`mt-1.5 break-words text-[26px] font-semibold leading-tight tracking-tight tabular-nums ${balance < 0 ? "text-rose-200" : "text-white"}`}>{renderAmount(balance)}</p></div>
      </div>
      {editable && <div className="flex items-center justify-between px-4 py-1.5">
        <button type="button" onClick={onEdit} aria-label={`Edit ${bank.name}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"><Edit2 className="size-3.5" />Kelola rekening<ArrowUpRight className="size-3.5 text-slate-400" /></button>
        <button type="button" onClick={onDelete} aria-label={`Hapus ${bank.name}`} title="Hapus rekening" className="flex size-11 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-rose-600"><Trash2 className="size-4" /></button>
      </div>}
    </article>
  );
}
