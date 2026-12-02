"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import {
  AlertTriangle,
  Bell,
  BriefcaseBusiness,
  CalendarClock,
  CheckCheck,
  PiggyBank,
  ReceiptText,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { buildNotifications, toYmd, type NotifKind, type NotifTone } from "@/lib/notifications";

const READ_KEY = "pf_notif_read";
const DAILY_TOAST_KEY = "pf_notif_daily_toast";
// Dua lonceng (sidebar desktop & header HP) terpasang bersamaan: toast harian cukup sekali
let dailyToastShownFor: string | null = null;

const KIND_ICON: Record<NotifKind, LucideIcon> = {
  daily: ReceiptText,
  due: CalendarClock,
  overdue: AlertTriangle,
  budget: PiggyBank,
  balance: WalletCards,
  reimburse: BriefcaseBusiness,
};

const TONE_ICON: Record<NotifTone, string> = {
  info: "bg-sky-50 text-sky-700",
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-rose-50 text-rose-700",
};

function readStoredIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeStoredIds(ids: string[]) {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(ids));
  } catch {
    // Penyimpanan diblokir: status dibaca hanya bertahan selama halaman terbuka
  }
}

export function NotificationBell({
  variant,
  onSelect,
}: {
  /** dark = sidebar desktop, light = header HP */
  variant: "dark" | "light";
  onSelect: (tab: string) => void;
}) {
  const { transactions, subscriptions, installments, banks, budgets, categories, settings, formatRp, showAlert, loading } =
    useAppState();
  const [open, setOpen] = useState(false);
  // Navigasi baru dirender setelah login (di klien), jadi aman membaca localStorage langsung
  const [readIds, setReadIds] = useState<string[]>(() => (typeof window === "undefined" ? [] : readStoredIds()));
  // Ganti hari saat tab dibuka lagi (aplikasi bisa terbuka semalaman)
  const [dayKey, setDayKey] = useState(() => toYmd(new Date()));

  useEffect(() => {
    const sync = () => {
      setDayKey(toYmd(new Date()));
      setReadIds(readStoredIds());
    };
    window.addEventListener("focus", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const notifications = useMemo(
    () =>
      buildNotifications({
        transactions,
        subscriptions,
        installments,
        banks,
        budgets,
        categories,
        reimburseLimit: settings.reimburseLimit,
        fmt: formatRp,
        today: new Date(`${dayKey}T12:00:00`),
      }),
    [transactions, subscriptions, installments, banks, budgets, categories, settings.reimburseLimit, formatRp, dayKey]
  );

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unread = notifications.filter((n) => !readSet.has(n.id));

  const markRead = useCallback(
    (ids: string[]) => {
      // Simpan hanya id yang masih relevan supaya penyimpanan tidak membengkak
      const current = new Set(notifications.map((n) => n.id));
      const next = Array.from(new Set([...readIds.filter((id) => current.has(id)), ...ids]));
      setReadIds(next);
      writeStoredIds(next);
    },
    [notifications, readIds]
  );

  // Pengingat harian: sekali sehari muncul sebagai toast saat aplikasi dibuka
  useEffect(() => {
    if (loading) return;
    const daily = notifications.find((n) => n.kind === "daily");
    if (!daily || readSet.has(daily.id) || dailyToastShownFor === dayKey) return;
    dailyToastShownFor = dayKey;
    try {
      if (localStorage.getItem(DAILY_TOAST_KEY) === dayKey) return;
      localStorage.setItem(DAILY_TOAST_KEY, dayKey);
    } catch {
      // tetap tampilkan sekali per sesi
    }
    showAlert(daily.body, "info", daily.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, dayKey, notifications]);

  const trigger =
    variant === "dark"
      ? "size-8 rounded-xl text-slate-400 hover:bg-white/10 hover:text-white focus-visible:outline-emerald-300"
      : "size-11 rounded-xl bg-slate-100 text-slate-600 focus-visible:outline-emerald-600";

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={unread.length > 0 ? `Notifikasi, ${unread.length} belum dibaca` : "Notifikasi"}
        title="Notifikasi"
        className={`relative flex shrink-0 items-center justify-center transition focus-visible:outline-2 focus-visible:outline-offset-2 ${trigger}`}
      >
        <Bell className={variant === "dark" ? "size-4" : "size-5"} />
        {unread.length > 0 && (
          <span
            aria-hidden
            className={`absolute flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-4 text-white ring-2 ${
              variant === "dark" ? "-right-1 -top-1 ring-slate-900" : "right-1 top-1 ring-slate-100"
            }`}
          >
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side={variant === "dark" ? "right" : "bottom"}
          align={variant === "dark" ? "start" : "end"}
          sideOffset={10}
          collisionPadding={12}
          className="z-[100]"
        >
          <Popover.Popup className="flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl shadow-slate-900/15 outline-none">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
              <Popover.Title className="flex-1 text-sm font-bold text-slate-900">
                Notifikasi
                {unread.length > 0 && (
                  <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                    {unread.length} baru
                  </span>
                )}
              </Popover.Title>
              {unread.length > 0 && (
                <button
                  type="button"
                  onClick={() => markRead(unread.map((n) => n.id))}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-500"
                >
                  <CheckCheck className="size-3.5" />
                  Tandai dibaca
                </button>
              )}
            </div>

            <ul className="custom-scrollbar min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((n) => {
                const Icon = KIND_ICON[n.kind];
                const isUnread = !readSet.has(n.id);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        markRead([n.id]);
                        setOpen(false);
                        onSelect(n.tab);
                      }}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none ${
                        isUnread ? "bg-emerald-50/40" : ""
                      }`}
                    >
                      <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl ${TONE_ICON[n.tone]}`}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[13px] leading-snug ${isUnread ? "font-bold text-slate-900" : "font-medium text-slate-600"}`}>
                          {n.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{n.body}</span>
                      </span>
                      {isUnread && <span aria-label="Belum dibaca" className="mt-2 size-2 shrink-0 rounded-full bg-emerald-500" />}
                    </button>
                  </li>
                );
              })}
            </ul>

            <p className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-[10px] leading-relaxed text-slate-400">
              Dihitung dari data lo setiap kali dibuka. Tagihan muncul 3 hari sebelum jatuh tempo.
            </p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
