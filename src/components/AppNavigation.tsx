"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff, KeyRound, LogOut, Menu, RefreshCw, Wallet, X, type LucideIcon } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { roleLabel } from "@/lib/users";
import { NotificationBell } from "@/components/NotificationBell";

type Tab = { id: string; label: string; icon: LucideIcon };
const groups = [
  { label: "Ringkasan", ids: ["dashboard", "report", "history", "input", "import"] },
  { label: "Keuangan", ids: ["bank", "pocket", "budget", "subscription", "installment"] },
  { label: "Aset & aktivitas", ids: ["portfolio", "ecommerce", "inventory"] },
  { label: "Pengaturan", ids: ["users", "configuration"] },
];
// HISOKA-ARC: sidebar terang & netral; aksen hanya untuk menu aktif. Fokus keyboard memakai ring Arc dari foundation.css.
const iconButton = "flex size-11 shrink-0 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg disabled:opacity-40";

export function AppNavigation({ tabs, activeTab, onSelect }: { tabs: Tab[]; activeTab: string; onSelect: (id: string) => void }) {
  const { user, logout, syncing, refreshData, hideNumbers, toggleHideNumbers } = useAppState();
  const [collapsed, setCollapsed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const closeMenu = () => {
    dialog.current?.close();
    menuButton.current?.focus();
  };
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (media.matches && dialog.current?.open) {
        dialog.current.close();
      }
    };
    media.addEventListener("change", closeOnDesktop);
    return () => {
      media.removeEventListener("change", closeOnDesktop);
    };
  }, []);

  const navigation = (compact: boolean, mobile = false) => (
    <nav aria-label="Menu utama" className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
      {groups.map(group => (
        <div key={group.label} className="mb-5 last:mb-0">
          {!compact && <p className="mb-1 px-3 text-xs text-fg-muted">{group.label}</p>}
          {compact && <div className="mx-3 mb-2 border-t border-line" />}
          <div className="space-y-0.5">
            {group.ids.flatMap(id => {
              const tab = tabs.find(item => item.id === id);
              if (!tab) return [];
              const active = activeTab === id;
              return <button key={id} title={compact ? tab.label : undefined} aria-label={tab.label} aria-current={active ? "page" : undefined}
                onClick={() => { onSelect(id); if (mobile) closeMenu(); }}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors ${compact ? "justify-center" : ""} ${active ? "bg-accent-subtle font-medium text-accent-strong" : "text-fg-secondary hover:bg-surface-muted hover:text-fg"}`}>
                <tab.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {!compact && <span className="flex-1 truncate">{tab.label}</span>}
              </button>;
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const utilities = (compact: boolean) => <div className={`flex gap-1 border-t border-line px-3 py-2 ${compact ? "flex-col items-center" : "items-center"}`}>
    <button className={iconButton} title="Sinkronkan data" aria-label="Sinkronkan data" disabled={syncing} onClick={() => refreshData()}><RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} strokeWidth={1.75} aria-hidden="true" /></button>
    {!compact && <span role="status" className="ml-auto text-xs text-fg-muted">{syncing ? "Menyinkronkan..." : "Data tersinkron"}</span>}
  </div>;

  // Sembunyikan nominal: di bagian atas sidebar supaya mudah dijangkau
  const privacyToggle = (compact: boolean) => <div className="px-3 pb-1">
    <button type="button" title={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"} aria-label={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"} aria-pressed={hideNumbers} onClick={toggleHideNumbers}
      className={`flex min-h-10 w-full items-center gap-3 rounded-xl border px-3 text-sm transition-colors ${compact ? "justify-center" : ""} ${hideNumbers ? "border-transparent bg-accent-subtle font-medium text-accent-strong" : "border-line text-fg-secondary hover:bg-surface-muted hover:text-fg"}`}>
      {hideNumbers ? <EyeOff className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
      {!compact && <span className="flex-1 text-left">{hideNumbers ? "Nominal disembunyikan" : "Sembunyikan nominal"}</span>}
    </button>
  </div>;

  const profile = (compact: boolean, mobile = false) => <div className={`flex gap-3 border-t border-line p-3 ${compact ? "flex-col items-center" : "items-center"}`}>
    <div aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-medium text-fg-secondary">{user?.username.slice(0, 2).toUpperCase()}</div>
    {!compact && <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-fg">{user?.username}</p><p className="text-xs text-fg-muted">{roleLabel(user?.role || "")}</p></div>}
    <button title="Ganti password" aria-label="Ganti password" className={iconButton} onClick={() => {
      if (mobile) closeMenu();
      onSelect("configuration");
      // ConfigView membaca hash ini untuk gulir & fokus ke form password
      setTimeout(() => { window.location.hash = "ganti-password"; }, 0);
    }}><KeyRound className="size-4" strokeWidth={1.75} aria-hidden="true" /></button>
    <button title="Keluar" aria-label="Keluar dari akun" className={`${iconButton} hover:text-danger`} onClick={() => { if (mobile) closeMenu(); logout(); }}><LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" /></button>
  </div>;

  return <>
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface text-fg lg:flex ${collapsed ? "w-20" : "w-64"}`}>
      <div className={`flex items-center gap-2 px-4 pb-4 pt-5 ${collapsed ? "flex-col" : ""}`}>
        <Wallet className="size-5 shrink-0 text-fg" strokeWidth={1.75} aria-hidden="true" />
        {!collapsed && <p className="flex-1 text-base font-medium">Smart Wallet</p>}
        <NotificationBell variant="dark" onSelect={onSelect} />
        <button className={`${iconButton} !size-9`} title={collapsed ? "Perluas menu" : "Ringkas menu"} aria-label={collapsed ? "Perluas menu" : "Ringkas menu"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" /> : <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />}</button>
      </div>
      {privacyToggle(collapsed)}{navigation(collapsed)}{utilities(collapsed)}{profile(collapsed)}
    </aside>
    <header className="fixed inset-x-0 top-0 z-40 flex h-[calc(4rem+env(safe-area-inset-top))] items-center gap-3 border-b border-line bg-surface px-4 pt-[env(safe-area-inset-top)] lg:hidden">
      <button ref={menuButton} aria-label="Buka menu navigasi" aria-haspopup="dialog" onClick={() => { dialog.current?.showModal(); }} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-fg-secondary hover:bg-surface-muted"><Menu className="size-5" strokeWidth={1.75} aria-hidden="true" /></button>
      <p className="min-w-0 flex-1 truncate text-base font-medium text-fg">{tabs.find(tab => tab.id === activeTab)?.label}</p>
      <NotificationBell variant="light" onSelect={onSelect} />
      <button aria-label={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"} aria-pressed={hideNumbers} onClick={toggleHideNumbers} className={`flex size-11 shrink-0 items-center justify-center rounded-xl border ${hideNumbers ? "border-transparent bg-accent-subtle text-accent-strong" : "border-line bg-surface text-fg-secondary hover:bg-surface-muted"}`}>{hideNumbers ? <EyeOff className="size-5" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="size-5" strokeWidth={1.75} aria-hidden="true" />}</button>
    </header>
    <dialog ref={dialog} onKeyDown={event => {
      if (event.key !== "Tab") return;
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }} aria-labelledby="mobile-menu-title" onCancel={closeMenu} onClick={event => { if (event.target === event.currentTarget) closeMenu(); }} className="mobile-navigation fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(21rem,calc(100%-2rem))] max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-black/30">
      <div className="flex h-full flex-col border-r border-line bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-xl">
        <div className="flex items-center gap-2 border-b border-line p-4"><Wallet className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" /><h2 id="mobile-menu-title" className="flex-1 text-base font-medium">Smart Wallet</h2><button autoFocus aria-label="Tutup menu" className={iconButton} onClick={closeMenu}><X className="size-5" strokeWidth={1.75} aria-hidden="true" /></button></div>
        <div className="pt-3">{privacyToggle(false)}</div>{navigation(false, true)}{utilities(false)}{profile(false, true)}
      </div>
    </dialog>
  </>;
}
