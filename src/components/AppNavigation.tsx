"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff, LogOut, Menu, RefreshCw, Wallet, X, type LucideIcon } from "lucide-react";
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
const iconButton = "flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 disabled:opacity-40";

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
          {!compact && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">{group.label}</p>}
          {compact && <div className="mx-3 mb-2 border-t border-white/10" />}
          <div className="space-y-1">
            {group.ids.flatMap(id => {
              const tab = tabs.find(item => item.id === id);
              if (!tab) return [];
              const active = activeTab === id;
              return <button key={id} title={compact ? tab.label : undefined} aria-label={tab.label} aria-current={active ? "page" : undefined}
                onClick={() => { onSelect(id); if (mobile) closeMenu(); }}
                className={`group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-emerald-300 ${compact ? "justify-center" : ""} ${active ? "bg-emerald-200 text-emerald-950 shadow-sm" : "text-slate-300 hover:bg-white/[0.06] hover:text-white"}`}>
                <tab.icon className={`size-[18px] shrink-0 ${active ? "text-emerald-800" : "text-slate-400 group-hover:text-emerald-300"}`} />
                {!compact && <><span className="flex-1">{tab.label}</span>{active && <span className="size-1.5 rounded-full bg-emerald-700" />}</>}
              </button>;
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const utilities = (compact: boolean) => <div className={`flex gap-1 border-t border-white/10 px-3 py-2 ${compact ? "flex-col items-center" : "items-center"}`}>
    <button className={iconButton} title="Sinkronisasi data" aria-label="Sinkronisasi data" disabled={syncing} onClick={() => refreshData()}><RefreshCw className={`size-[18px] ${syncing ? "animate-spin" : ""}`} /></button>
    {!compact && <span role="status" className="ml-auto text-[11px] text-slate-400">{syncing ? "Memuat..." : "Kontrol data"}</span>}
  </div>;

  // Sembunyikan nominal: di bagian atas sidebar supaya mudah dijangkau
  const privacyToggle = (compact: boolean) => <div className="px-3 pb-1">
    <button type="button" title={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"} aria-label={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"} aria-pressed={hideNumbers} onClick={toggleHideNumbers}
      className={`flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-emerald-300 ${compact ? "justify-center" : ""} ${hideNumbers ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200" : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white"}`}>
      {hideNumbers ? <EyeOff className="size-[18px] shrink-0" /> : <Eye className="size-[18px] shrink-0" />}
      {!compact && <span className="flex-1 text-left">{hideNumbers ? "Nominal disembunyikan" : "Sembunyikan nominal"}</span>}
    </button>
  </div>;

  const profile = (compact: boolean, mobile = false) => <div className={`flex gap-3 border-t border-white/10 p-3 ${compact ? "flex-col items-center" : "items-center"}`}>
    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-200/10 text-sm font-semibold text-emerald-200">{user?.username.slice(0, 2).toUpperCase()}</div>
    {!compact && <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{user?.username}</p><p className="mt-0.5 text-[11px] text-slate-400">{roleLabel(user?.role || "")}</p></div>}
    <button title="Keluar" aria-label="Keluar" className={`${iconButton} hover:text-rose-300`} onClick={() => { if (mobile) closeMenu(); logout(); }}><LogOut className="size-[18px]" /></button>
  </div>;

  return <>
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-white/5 bg-slate-900 text-white lg:flex ${collapsed ? "w-20" : "w-72"}`}>
      <div className={`flex items-center gap-3 px-4 py-6 ${collapsed ? "flex-col" : ""}`}>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-200 text-emerald-950"><Wallet className="size-5" /></div>
        {!collapsed && <div className="flex-1"><p className="text-[15px] font-bold tracking-tight">Smart Wallet<span className="text-emerald-300">.</span></p><p className="mt-0.5 text-[10px] text-slate-400">Your money, in focus.</p></div>}
        <NotificationBell variant="dark" onSelect={onSelect} />
        <button className={`${iconButton} !size-8`} title={collapsed ? "Perluas menu" : "Ringkas menu"} aria-label={collapsed ? "Perluas menu" : "Ringkas menu"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}</button>
      </div>
      {privacyToggle(collapsed)}{navigation(collapsed)}{utilities(collapsed)}{profile(collapsed)}
    </aside>
    <header className="fixed inset-x-0 top-0 z-40 flex h-[calc(4rem+env(safe-area-inset-top))] items-center gap-3 border-b border-slate-200 bg-white/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
      <button ref={menuButton} aria-label="Buka menu navigasi" aria-haspopup="dialog" onClick={() => { dialog.current?.showModal(); }} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 focus-visible:outline-emerald-600"><Menu className="size-5" /></button>
      <div className="min-w-0 flex-1"><p className="text-[10px] font-semibold tracking-wide text-slate-500">SMART WALLET</p><p className="truncate text-sm font-bold text-slate-900">{tabs.find(tab => tab.id === activeTab)?.label}</p></div>
      <NotificationBell variant="light" onSelect={onSelect} />
      <button aria-label={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"} aria-pressed={hideNumbers} onClick={toggleHideNumbers} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">{hideNumbers ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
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
    }} aria-labelledby="mobile-menu-title" onCancel={closeMenu} onClick={event => { if (event.target === event.currentTarget) closeMenu(); }} className="mobile-navigation fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(21rem,calc(100%-2rem))] max-w-none border-0 bg-transparent p-0 text-white backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm">
      <div className="flex h-full flex-col bg-slate-900 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-3 border-b border-white/10 p-4"><div className="flex size-10 items-center justify-center rounded-2xl bg-emerald-200 text-emerald-950"><Wallet className="size-5" /></div><h2 id="mobile-menu-title" className="flex-1 font-bold">Smart Wallet<span className="text-emerald-300">.</span></h2><button autoFocus aria-label="Tutup menu" className={iconButton} onClick={closeMenu}><X className="size-5" /></button></div>
        <div className="pt-3">{privacyToggle(false)}</div>{navigation(false, true)}{utilities(false)}{profile(false, true)}
      </div>
    </dialog>
  </>;
}
