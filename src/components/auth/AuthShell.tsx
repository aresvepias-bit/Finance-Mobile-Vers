"use client";

import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, ShieldCheck, Wallet } from "lucide-react";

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
    <div className="relative min-h-[100dvh] bg-slate-950 font-sans text-white overflow-hidden flex flex-col">
      <div className="pointer-events-none absolute -top-32 -left-24 w-80 h-80 sm:w-[28rem] sm:h-[28rem] rounded-full bg-emerald-600/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 w-80 h-80 sm:w-[28rem] sm:h-[28rem] rounded-full bg-teal-600/20 blur-3xl" />

      <main className="relative z-10 flex-1 flex flex-col justify-center w-full max-w-md mx-auto px-5 sm:px-0 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <header className="mb-8 sm:text-center animate-fade-in-up">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/30">
            <Wallet className="w-7 h-7 text-white" />
          </div>
          <h1 className="mt-5 text-[28px] sm:text-2xl leading-tight font-black tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">{subtitle}</p>
        </header>

        <section className="sm:bg-slate-900/60 sm:backdrop-blur-xl sm:border sm:border-slate-800 sm:rounded-3xl sm:p-8 sm:shadow-2xl animate-fade-in-up">
          {children}
        </section>

        <footer className="mt-8 space-y-2 text-center text-[11px] font-semibold text-slate-500">
          {footer}
          <p className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500/80" />
            Password disimpan terenkripsi · sesi aman 30 hari
          </p>
        </footer>
      </main>
    </div>
  );
}

export const authInputCls =
  "w-full h-12 rounded-2xl bg-slate-900/80 sm:bg-slate-950/80 border border-slate-800 pl-11 pr-4 text-base text-white placeholder:text-slate-600 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30";

export function AuthField({
  label,
  icon,
  hint,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-bold text-slate-300 mb-2">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 pl-4 flex items-center text-slate-500">{icon}</span>
        {children}
      </div>
      {hint}
    </div>
  );
}

/** Input password dengan tombol tampil/sembunyi dan peringatan Caps Lock. */
export function PasswordInput({
  value,
  onChange,
  autoComplete,
  placeholder = "Masukkan password",
  autoFocus,
}: {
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
        className="absolute inset-y-0 right-0 w-12 flex items-center justify-center text-slate-500 hover:text-slate-300 rounded-r-2xl"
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
