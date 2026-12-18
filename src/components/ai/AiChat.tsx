"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Eraser, Send, Sparkles, X } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { apiService } from "@/lib/services/api";
import { AiText } from "./AiText";

interface Msg {
  role: "user" | "model";
  text: string;
  error?: boolean;
}

const SUGGESTIONS = [
  "Bulan ini gue paling boros di mana?",
  "Berapa total biaya kerja yang ditanggung kantor bulan ini?",
  "Bandingin pengeluaran bulan ini sama bulan lalu",
  "Kasih 3 saran hemat dari data gue",
];

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Tombol melayang + panel chat "Tanya Gemini". Dipasang sekali di halaman utama. */
export function AiChat() {
  const { walletFilter, hideNumbers } = useAppState();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    // Pesan error tidak ikut dikirim sebagai riwayat
    const history = [...messages.filter((m) => !m.error), { role: "user" as const, text: q }];
    setMessages((m) => [...m.filter((x) => !x.error), { role: "user", text: q }]);
    setInput("");
    setBusy(true);
    const res = await apiService.aiChat({
      month: currentMonth(),
      wallet: walletFilter,
      messages: history.map(({ role, text }) => ({ role, text })),
    });
    setBusy(false);
    setMessages((m) => [
      ...m,
      res.status === "success"
        ? { role: "model", text: String(res.data?.reply ?? "") }
        : { role: "model", text: res.message || "Gagal menghubungi AI.", error: true },
    ]);
  };

  const panel = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[90] bg-slate-950/30 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-none"
          />
          <motion.aside
            key="panel"
            role="dialog"
            aria-label="Tanya Gemini"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="fixed inset-y-0 right-0 z-[95] flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[28rem]"
          >
            <header className="flex items-center gap-3 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] text-white">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-emerald-200 text-emerald-950">
                <Sparkles className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Tanya Gemini</p>
                <p className="truncate text-[11px] text-white/60">
                  Data {walletFilter === "all" ? "semua dompet" : `dompet ${walletFilter}`} · 3 bulan terakhir
                </p>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  title="Mulai percakapan baru"
                  aria-label="Mulai percakapan baru"
                  onClick={() => {
                    setMessages([]);
                    setRevealed(new Set());
                  }}
                  className="flex size-9 items-center justify-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white"
                >
                  <Eraser className="size-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setOpen(false)}
                className="flex size-9 items-center justify-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X className="size-5" />
              </button>
            </header>

            <div ref={listRef} className="custom-scrollbar flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-4">
              {messages.length === 0 && (
                <div className="space-y-4 pt-4">
                  <p className="text-center text-xs leading-relaxed text-slate-500">
                    Tanya apa aja soal keuangan lo. Gemini menjawab dari ringkasan transaksi, budget, cicilan, dan langganan.
                  </p>
                  <div className="grid gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => ask(s)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-medium text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/60"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m, i) => {
                const hidden = hideNumbers && m.role === "model" && !m.error && !revealed.has(i);
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        m.role === "user"
                          ? "rounded-br-md bg-slate-900 text-white"
                          : m.error
                            ? "rounded-bl-md border border-rose-200 bg-rose-50 text-rose-700"
                            : "rounded-bl-md border border-slate-200 bg-white text-slate-700 shadow-sm"
                      }`}
                    >
                      {m.role === "model" && !m.error ? (
                        hidden ? (
                          <button
                            type="button"
                            onClick={() => setRevealed((r) => new Set(r).add(i))}
                            className="text-left"
                          >
                            <span className="block select-none blur-sm" aria-hidden>
                              <AiText text={m.text} />
                            </span>
                            <span className="mt-1 block text-[11px] font-semibold text-emerald-700">
                              Nominal disembunyikan · ketuk untuk lihat
                            </span>
                          </button>
                        ) : (
                          <AiText text={m.text} />
                        )
                      ) : (
                        <span className="whitespace-pre-wrap">{m.text}</span>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {busy && (
                <div className="flex items-center gap-1.5 px-1 py-2" aria-label="Gemini sedang menjawab">
                  {[0, 1, 2].map((d) => (
                    <motion.span
                      key={d}
                      className="size-2 rounded-full bg-emerald-500"
                      animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }}
                    />
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="border-t border-slate-200 bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      ask(input);
                    }
                  }}
                  rows={1}
                  maxLength={2000}
                  placeholder="Tulis pertanyaan..."
                  aria-label="Pertanyaan"
                  className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-[13px] outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                />
                <button
                  type="submit"
                  aria-label="Kirim"
                  disabled={busy || !input.trim()}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Send className="size-4" />
                </button>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                Dijawab Gemini dari ringkasan data lo (tanpa nomor rekening). Bisa keliru, cek lagi angka penting.
              </p>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {!open && (
        <motion.button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Tanya Gemini"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileTap={{ scale: 0.97 }}
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 flex h-12 min-w-12 items-center justify-center gap-2 rounded-full border border-line bg-surface-raised px-4 text-sm font-medium text-fg shadow-xl transition-colors hover:bg-surface-muted sm:pr-5 print:hidden"
        >
          <Sparkles className="size-5 text-accent-strong" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Tanya AI</span>
        </motion.button>
      )}
      {typeof document !== "undefined" && createPortal(panel, document.body)}
    </>
  );
}
