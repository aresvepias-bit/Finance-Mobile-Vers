"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import {
  AlertTriangle,
  Bell,
  BriefcaseBusiness,
  CalendarClock,
  CheckCheck,
  Landmark,
  PiggyBank,
  ReceiptText,
  Repeat,
  Target,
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
  dca: Repeat,
  price: Target,
  deposit: Landmark,
};

const TONE_ICON: Record<NotifTone, string> = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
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
  const { transactions, subscriptions, installments, banks, budgets, categories, settings, investments, investmentPlans, deposits, formatRp, showAlert, loading } =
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
        investments,
        investmentPlans,
        deposits,
        fmt: formatRp,
        today: new Date(`${dayKey}T12:00:00`),
      }),
    [transactions, subscriptions, installments, banks, budgets, categories, settings.reimburseLimit, investments, investmentPlans, deposits, formatRp, dayKey]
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
      ? "size-9 rounded-xl text-fg-muted hover:bg-surface-muted hover:text-fg"
      : "size-11 rounded-xl border border-line bg-surface text-fg-secondary hover:bg-surface-muted";

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={unread.length > 0 ? `Notifikasi, ${unread.length} belum dibaca` : "Notifikasi"}
        title="Notifikasi"
        className={`relative flex shrink-0 items-center justify-center transition-colors ${trigger}`}
      >
        <Bell className={variant === "dark" ? "size-4" : "size-5"} strokeWidth={1.75} aria-hidden="true" />
        {unread.length > 0 && (
          <span
            aria-hidden
            className={`absolute flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-medium leading-4 text-white tabular-nums ring-2 ${
              variant === "dark" ? "-right-0.5 -top-0.5 ring-surface" : "right-1 top-1 ring-surface"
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
          <Popover.Popup className="flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised text-fg shadow-xl outline-none">
            <div className="flex items-center gap-2 border-b border-line-subtle px-4 py-3">
              <Popover.Title className="flex-1 text-sm font-medium text-fg">
                Notifikasi
                {unread.length > 0 && (
                  <span className="ml-2 font-normal text-fg-muted">
                    {unread.length} baru
                  </span>
                )}
              </Popover.Title>
              {unread.length > 0 && (
                <button
                  type="button"
                  onClick={() => markRead(unread.map((n) => n.id))}
                  className="flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-accent-strong transition-colors hover:bg-surface-muted"
                >
                  <CheckCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Tandai dibaca
                </button>
              )}
            </div>

            <ul className="custom-scrollbar min-h-0 flex-1 divide-y divide-line-subtle overflow-y-auto">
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
                      className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted ${
                        isUnread ? "bg-accent-subtle/40" : ""
                      }`}
                    >
                      <Icon className={`mt-0.5 size-4 shrink-0 ${TONE_ICON[n.tone]}`} strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${isUnread ? "font-medium text-fg" : "text-fg-secondary"}`}>
                          {n.title}
                        </span>
                        <span className="mt-0.5 block text-sm text-fg-muted">{n.body}</span>
                      </span>
                      {isUnread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"><span className="sr-only">Belum dibaca</span></span>}
                    </button>
                  </li>
                );
              })}
            </ul>

            <p className="border-t border-line-subtle px-4 py-2.5 text-xs text-fg-muted">
              Dihitung dari data lo setiap kali dibuka. Tagihan muncul 3 hari sebelum jatuh tempo, alert harga sekali sehari saat terpenuhi.
            </p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
