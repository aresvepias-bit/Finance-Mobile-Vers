"use client";

import React, { useState } from "react";
import { useAppState } from "@/hooks/useAppState";
import { isValidEmail, passwordProblem, PASSWORD_MIN_LENGTH } from "@/lib/users";
import { Check, KeyRound, Loader2, Lock, LogOut, Mail } from "lucide-react";
import { AuthError, AuthField, AuthShell, PasswordInput, authInputCls } from "./AuthShell";

/** Dipaksa tampil setelah login dengan password lama yang lemah; server menolak API data sampai selesai. */
export function ChangePasswordScreen() {
  const { user, updateProfile, logout, showAlert } = useAppState();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const needsEmail = !user?.email;
  const rules = [
    { ok: next.length >= PASSWORD_MIN_LENGTH, label: `Minimal ${PASSWORD_MIN_LENGTH} karakter` },
    { ok: /[a-zA-Z]/.test(next) && /\d/.test(next), label: "Ada huruf dan angka" },
    { ok: !!next && next === confirm, label: "Kedua password sama" },
  ];

  const clearError = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(next);
    if (!current) return setError("Masukkan password lama.");
    if (problem) return setError(problem);
    if (next !== confirm) return setError("Konfirmasi password tidak sama.");
    if (email.trim() && !isValidEmail(email.trim())) return setError("Format email tidak valid!");

    setSubmitting(true);
    const res = await updateProfile({
      currentPassword: current,
      newPassword: next,
      ...(email.trim() ? { email: email.trim() } : {}),
    });
    setSubmitting(false);

    if (res.status === "success") {
      showAlert("Password baru aktif. Pakai password ini untuk login berikutnya.", "success", "Password diganti");
    } else {
      setError(res.message || "Gagal mengganti password.");
    }
  };

  return (
    <AuthShell
      title="Ganti password dulu"
      subtitle={`Halo ${user?.username}, password lama lo terlalu lemah. Buat password baru sebelum lanjut ke aplikasi.`}
      footer={
        <button type="button" onClick={() => logout()} className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white">
          <LogOut className="w-3.5 h-3.5" /> Keluar
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <AuthField label="Password lama" icon={<Lock className="w-4.5 h-4.5" />}>
          <PasswordInput value={current} onChange={clearError(setCurrent)} autoComplete="current-password" autoFocus />
        </AuthField>

        <AuthField label="Password baru" icon={<KeyRound className="w-4.5 h-4.5" />}>
          <PasswordInput value={next} onChange={clearError(setNext)} autoComplete="new-password" placeholder="Buat password baru" />
        </AuthField>

        <AuthField label="Ulangi password baru" icon={<KeyRound className="w-4.5 h-4.5" />}>
          <PasswordInput value={confirm} onChange={clearError(setConfirm)} autoComplete="new-password" placeholder="Ketik ulang password baru" />
        </AuthField>

        <ul className="grid gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/50 px-4 py-3">
          {rules.map((r) => (
            <li key={r.label} className={`flex items-center gap-2 text-xs font-semibold ${r.ok ? "text-emerald-400" : "text-slate-500"}`}>
              <span className={`w-4 h-4 rounded-full flex items-center justify-center ${r.ok ? "bg-emerald-500/20" : "bg-slate-800"}`}>
                {r.ok && <Check className="w-3 h-3" />}
              </span>
              {r.label}
            </li>
          ))}
        </ul>

        {needsEmail && (
          <AuthField
            label="Email login (opsional)"
            icon={<Mail className="w-4.5 h-4.5" />}
            hint={<p className="mt-1.5 text-[11px] text-slate-500 font-semibold">Setelah diisi, login pakai email ini.</p>}
          >
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => clearError(setEmail)(e.target.value)}
              placeholder="nama@email.com"
              className={authInputCls}
            />
          </AuthField>
        )}

        <AuthError message={error} />

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 font-bold text-base text-white shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition active:scale-[0.98] hover:from-emerald-600 hover:to-teal-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <KeyRound className="w-5 h-5" />}
          {submitting ? "Menyimpan..." : "Simpan password baru"}
        </button>
      </form>
    </AuthShell>
  );
}
