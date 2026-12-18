"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Info, X } from "lucide-react";
import { useAppState, type Toast } from "@/hooks/useAppState";

const DURATION: Record<Toast["type"], number> = { success: 4000, error: 6000, info: 5000 };

// Arc: toast = lapisan melayang (surface-raised + shadow). Warna status hanya di ikon & garis waktu.
const TONE: Record<Toast["type"], { icon: string; bar: string }> = {
  success: { icon: "text-success", bar: "bg-success" },
  error: { icon: "text-danger", bar: "bg-danger" },
  info: { icon: "text-info", bar: "bg-info" },
};

function ToastIcon({ type }: { type: Toast["type"] }) {
  if (type === "info") return <Info className="size-5" strokeWidth={1.75} aria-hidden="true" />;
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {type === "success" ? (
        <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-check-draw" />
      ) : (
        <path d="M7 7l10 10M17 7L7 17" className="animate-check-draw" />
      )}
    </svg>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(DURATION[toast.type]);
  const startedRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tone = TONE[toast.type];

  const close = useCallback(() => {
    setLeaving(true);
    setTimeout(() => onDismiss(toast.id), 220);
  }, [onDismiss, toast.id]);

  const startTimer = useCallback(() => {
    startedRef.current = Date.now();
    timerRef.current = setTimeout(close, remainingRef.current);
  }, [close]);

  useEffect(() => {
    startTimer();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [startTimer]);

  // Jeda hitung mundur saat kursor di atas toast
  const pause = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    remainingRef.current -= Date.now() - startedRef.current;
    setPaused(true);
  };
  const resume = () => {
    setPaused(false);
    startTimer();
  };

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      onMouseEnter={pause}
      onMouseLeave={resume}
      className={`pointer-events-auto relative w-full sm:w-[360px] overflow-hidden rounded-2xl border border-line bg-surface-raised text-fg shadow-xl ${
        leaving ? "animate-toast-out" : "animate-toast-in"
      }`}
    >
      <div className="flex items-start gap-3 p-4 pr-10">
        <span className={`mt-px shrink-0 ${tone.icon}`}>
          <ToastIcon type={toast.type} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg">{toast.title}</p>
          <p className="mt-0.5 break-words text-sm text-fg-secondary">{toast.message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={close}
        className="absolute right-2.5 top-2.5 flex size-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
        aria-label="Tutup notifikasi"
      >
        <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-surface-muted">
        <div
          className={`h-full ${tone.bar} toast-progress`}
          style={{ animationDuration: `${DURATION[toast.type]}ms`, animationPlayState: paused ? "paused" : "running" }}
        />
      </div>
    </div>
  );
}

/** Tumpukan toast: kanan bawah di desktop, atas-tengah di HP. */
export function Toaster() {
  const { toasts, dismissToast } = useAppState();
  return (
    <div className="fixed z-[80] pointer-events-none inset-x-4 top-4 flex flex-col gap-2.5 sm:inset-x-auto sm:top-auto sm:bottom-6 sm:right-6 sm:flex-col-reverse">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
      ))}
    </div>
  );
}
