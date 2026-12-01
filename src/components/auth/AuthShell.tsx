"use client";

import React, { useId, useState } from "react";
import { AlertCircle, ArrowUpRight, ChartNoAxesCombined, Eye, EyeOff, ShieldCheck, Wallet } from "lucide-react";

// Kerangka layar login & ganti password: penuh layar di HP, kartu di tengah di layar lebar

export function AuthShell({
  title,
  subtitle,
  footer,
  children,
}: {
  title: string;
  subtitle: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-dvh bg-slate-950 font-sans text-white lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-white/10 bg-[#1b2820] p-12 lg:flex xl:p-16">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -left-48 size-[38rem] rounded-full border-[80px] border-emerald-200/[0.04]" />
        <div className="relative flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-200 text-emerald-950"><Wallet className="size-6" /></div><span className="text-lg font-bold tracking-tight">Smart Wallet<span className="text-emerald-300">.</span></span></div>
        <div className="relative my-12 max-w-lg">
          <p className="mb-6 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-200">A little clarity. Every day.</p>
          <h2 className="text-5xl font-medium leading-[1.12] tracking-tight xl:text-6xl">Keuangan rapi.<br /><span className="text-emerald-200">Pikiran tenang.</span></h2>
          <p className="mt-6 max-w-sm text-base leading-relaxed text-white/60">Dari pengeluaran harian sampai rencana masa depan. Semua punya tempat, dalam satu dashboard.</p>
          <div className="mt-10 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <div className="flex items-center gap-3"><ChartNoAxesCombined className="size-5 text-emerald-200" /><span className="flex-1 text-sm font-medium">Langkah kecil, arah yang jelas</span><ArrowUpRight className="size-5 text-white/40" /></div>
            <div aria-hidden="true" className="mt-6 flex h-24 items-end gap-3">{[28, 42, 34, 58, 48, 72, 64, 90, 100].map((height, index) => <div key={index} style={{ height: `${height}%` }} className={`flex-1 rounded-t-md ${index > 5 ? "bg-emerald-200" : "bg-emerald-200/20"}`} />)}</div>
            <p className="mt-4 text-xs text-white/50">Catat. Alokasikan. Pantau.</p>
          </div>
        </div>
        <p className="relative text-xs text-white/40">Your money, in focus.</p>
      </section>
      <section className="flex min-w-0 flex-col justify-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-12 lg:px-14">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-12 flex items-center gap-3 lg:hidden"><div className="flex size-10 items-center justify-center rounded-2xl bg-emerald-200 text-emerald-950"><Wallet className="size-5" /></div><span className="font-bold">Smart Wallet<span className="text-emerald-300">.</span></span></div>
          <header className="mb-8 animate-fade-in-up"><p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300">Ruang keuangan pribadi lo</p><h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{title}</h1><p className="mt-3 text-sm leading-relaxed text-slate-400">{subtitle}</p></header>
          {children}
          <footer className="mt-8 space-y-5 text-center text-xs leading-relaxed text-slate-400">{footer}<p className="flex items-center justify-center gap-2 border-t border-white/10 pt-6"><ShieldCheck className="size-4 shrink-0 text-emerald-300" />Satu tempat untuk keuangan pribadi lo.</p></footer>
        </div>
      </section>
    </main>
  );
}

export const authInputCls =
  "w-full h-14 rounded-xl bg-white/[0.04] border border-white/15 pl-11 pr-4 text-base text-white placeholder:text-slate-500 outline-none transition hover:border-white/25 focus:border-emerald-300 focus:ring-4 focus:ring-emerald-300/10";

export function AuthField({
  label,
  icon,
  hint,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactElement<{ id?: string }>;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-300 mb-2">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 pl-4 flex items-center text-slate-500">{icon}</span>
        {React.cloneElement(children, { id })}
      </div>
      {hint}
    </div>
  );
}

/** Input password dengan tombol tampil/sembunyi dan peringatan Caps Lock. */
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder = "Masukkan password",
  autoFocus,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  return (
    <>
      <input
        id={id}
        type={visible ? "text" : "password"}
        required
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={128}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
        onBlur={() => setCapsLock(false)}
        placeholder={placeholder}
        className={`${authInputCls} pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 w-12 flex items-center justify-center text-slate-400 hover:text-white rounded-r-xl focus-visible:outline-2 focus-visible:outline-emerald-300"
        aria-pressed={visible}
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
      >
        {visible ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
      </button>
      {capsLock && <p className="absolute -bottom-5 left-1 text-[11px] font-semibold text-amber-400">Caps Lock aktif</p>}
    </>
  );
}

export function AuthError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-300">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
