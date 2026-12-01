"use client";

import React, { useState } from "react";
import { useAppState } from "@/hooks/useAppState";
import { ArrowRight, Loader2, Lock, Mail } from "lucide-react";
import { AuthError, AuthField, AuthShell, PasswordInput, authInputCls } from "./AuthShell";

export function LoginScreen() {
  const { login } = useAppState();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Email dan password wajib diisi!");
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(email.trim(), password);
      if (res.status !== "success") {
        setError(res.message || "Email atau password salah!");
        setPassword("");
      }
    } catch {
      setError("Tidak bisa terhubung ke server. Coba lagi sebentar.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Selamat datang lagi."
      subtitle="Masuk dan lihat gambaran keuangan lo hari ini."
      footer={<p>Lupa password? Minta Superadmin reset di menu Kelola User.</p>}
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate aria-busy={submitting}>
        <AuthField label="Email" icon={<Mail className="w-4.5 h-4.5" />}>
          <input
            type="text"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError("");
            }}
            placeholder="nama@email.com"
            className={authInputCls}
          />
        </AuthField>

        <AuthField label="Password" icon={<Lock className="w-4.5 h-4.5" />}>
          <PasswordInput
            value={password}
            onChange={(v) => {
              setPassword(v);
              setError("");
            }}
            autoComplete="current-password"
          />
        </AuthField>

        <AuthError message={error} />

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-14 rounded-xl bg-emerald-200 font-semibold text-base text-emerald-950 flex items-center justify-center gap-3 transition active:scale-[0.98] hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" /> Memeriksa...
            </>
          ) : (
            <>
              Masuk ke dashboard <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
