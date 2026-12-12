"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, RefreshCw, Sparkles } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { apiService } from "@/lib/services/api";
import { inView, panel, rise, SectionTitle, stagger } from "../dashboard/motionKit";

type Item = { tone: "positive" | "warning" | "info"; title: string; text: string };
type Entry = { generatedAt: string; items: Item[] };

const TONE = {
  positive: { icon: CheckCircle2, box: "border-emerald-200 bg-emerald-50/50", icon_: "bg-emerald-100 text-emerald-700" },
  warning: { icon: AlertTriangle, box: "border-amber-200 bg-amber-50/50", icon_: "bg-amber-100 text-amber-700" },
  info: { icon: Info, box: "border-slate-200 bg-slate-50/60", icon_: "bg-sky-100 text-sky-700" },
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
    <motion.section variants={rise} {...inView} className={`${panel} group/section relative overflow-hidden p-5 sm:p-6`}>
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-emerald-200/30 blur-3xl" />
      <SectionTitle
        icon={Sparkles}
        title="Insight AI"
        subtitle={entry ? `${monthLabel} · dibuat ${generatedLabel}` : `Analisis Gemini untuk ${monthLabel}`}
        help="Dibuat Gemini dari ringkasan data (total per kategori, keterangan transaksi yang digabung, budget, cicilan, langganan) tanpa nomor rekening. Hasil disimpan, jadi tidak dibuat ulang setiap Dashboard dibuka. AI bisa keliru: cek lagi angka penting."
        action={
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {busy ? <RefreshCw className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-emerald-300" />}
            {busy ? "Menganalisis..." : entry ? "Perbarui" : "Buat insight"}
          </button>
        }
      />

      <AnimatePresence mode="wait">
        {busy && !entry ? (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </motion.div>
        ) : entry ? (
          <motion.ul
            key={entry.generatedAt}
            variants={stagger(0.07)}
            initial="hidden"
            animate="show"
            className={`grid gap-3 md:grid-cols-2 ${busy ? "opacity-50" : ""} ${hideNumbers ? "select-none blur-sm" : ""}`}
            aria-hidden={hideNumbers || undefined}
          >
            {entry.items.map((it, i) => {
              const t = TONE[it.tone] ?? TONE.info;
              return (
                <motion.li key={i} variants={rise} className={`flex gap-3 rounded-xl border p-3.5 ${t.box}`}>
                  <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${t.icon_}`}>
                    <t.icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-slate-900">{it.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{it.text}</span>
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
            className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 px-5 py-8 text-center"
          >
            <Sparkles className="size-6 text-emerald-400" />
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              {error ?? "Klik Buat insight supaya Gemini merangkum pola pengeluaran, perubahan dari bulan lalu, dan saran hemat bulan ini."}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      {hideNumbers && entry && (
        <p className="mt-3 text-center text-[11px] text-slate-400">Insight disembunyikan karena mode sembunyikan nominal aktif.</p>
      )}
    </motion.section>
  );
}
