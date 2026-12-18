"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, RefreshCw, Sparkles } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { apiService } from "@/lib/services/api";
import { inView, panel, rise, SectionTitle, stagger } from "../dashboard/motionKit";

type Item = { tone: "positive" | "warning" | "info"; title: string; text: string };
type Entry = { generatedAt: string; items: Item[] };

// Arc: warna hanya pada ikon status, selalu bersama label (judul insight + label sr-only)
const TONE = {
  positive: { icon: CheckCircle2, cls: "text-success", label: "Kabar baik" },
  warning: { icon: AlertTriangle, cls: "text-warning", label: "Perlu diwaspadai" },
  info: { icon: Info, cls: "text-info", label: "Info" },
} as const;

/** Kartu "Insight AI" di Dashboard: dibuat Gemini saat diminta, lalu disimpan per bulan + dompet. */
export function AiInsights({ period, monthLabel }: { period: string; monthLabel: string }) {
  const { settings, walletFilter, hideNumbers, showAlert } = useAppState();
  const key = `${period}|${walletFilter}`;
  const [fresh, setFresh] = useState<Record<string, Entry>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entry = fresh[key] ?? settings.aiInsights?.[key] ?? null;

  const generate = async () => {
    setBusy(true);
    setError(null);
    const res = await apiService.aiInsights({ month: period, wallet: walletFilter });
    setBusy(false);
    if (res.status === "success" && res.data?.items) {
      setFresh((f) => ({ ...f, [key]: { generatedAt: res.data.generatedAt, items: res.data.items } }));
    } else {
      setError(res.message || "Gagal membuat insight.");
      showAlert(res.message || "Gagal membuat insight.", "error");
    }
  };

  const generatedLabel = entry
    ? new Date(entry.generatedAt).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
      <SectionTitle
        title="Insight AI"
        subtitle={entry ? `${monthLabel}, dibuat ${generatedLabel}` : `Analisis Gemini untuk ${monthLabel}`}
        help="Dibuat Gemini dari ringkasan data (total per kategori, keterangan transaksi yang digabung, budget, cicilan, langganan) tanpa nomor rekening. Hasil disimpan, jadi tidak dibuat ulang setiap Dashboard dibuka. AI bisa keliru: cek lagi angka penting."
        action={
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-sm font-medium text-fg transition-colors hover:bg-surface-muted disabled:opacity-60"
          >
            {busy ? (
              <RefreshCw className="size-4 animate-spin motion-reduce:animate-none" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sparkles className="size-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            {busy ? "Menganalisis..." : entry ? "Perbarui insight" : "Buat insight"}
          </button>
        }
      />

      <AnimatePresence mode="wait">
        {busy && !entry ? (
          <motion.div key="loading" role="status" aria-label="Membuat insight" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-x-8 gap-y-5 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="mt-0.5 size-4 shrink-0 animate-pulse rounded-full bg-surface-muted motion-reduce:animate-none" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-1/2 animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
                  <div className="h-3 w-full animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
                  <div className="h-3 w-4/5 animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
                </div>
              </div>
            ))}
          </motion.div>
        ) : entry ? (
          <motion.ul
            key={entry.generatedAt}
            variants={stagger()}
            initial="hidden"
            animate="show"
            className={`grid gap-x-8 gap-y-5 md:grid-cols-2 ${busy ? "opacity-50" : ""} ${hideNumbers ? "select-none blur-sm" : ""}`}
            aria-hidden={hideNumbers || undefined}
          >
            {entry.items.map((it, i) => {
              const t = TONE[it.tone] ?? TONE.info;
              return (
                <motion.li key={i} variants={rise} className="flex gap-3">
                  <t.icon className={`mt-0.5 size-4 shrink-0 ${t.cls}`} strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-fg">
                      <span className="sr-only">{t.label}: </span>
                      {it.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-fg-secondary">{it.text}</span>
                  </span>
                </motion.li>
              );
            })}
          </motion.ul>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-5 py-8 text-center"
            role={error ? "alert" : undefined}
          >
            <p className={`max-w-sm text-sm ${error ? "text-danger" : "text-fg-secondary"}`}>
              {error ?? "Klik Buat insight supaya Gemini merangkum pola pengeluaran, perubahan dari bulan lalu, dan saran hemat bulan ini."}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      {hideNumbers && entry && (
        <p className="mt-3 text-center text-xs text-fg-muted">Insight disembunyikan karena mode sembunyikan nominal aktif.</p>
      )}
    </motion.section>
  );
}
