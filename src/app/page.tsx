"use client";

import React, { useState } from "react";
import { useAppState } from "@/hooks/useAppState";
import {
  LayoutDashboard,
  PlusCircle,
  Wallet,
  PieChart,
  ShoppingBag,
  Calendar,
  Package,
  PiggyBank,
  Settings,
  LogOut,
  RefreshCw,
  Landmark,
  Split,
  Eye,
  EyeOff,
  User as UserIcon,
  Menu,
  X,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  Users,
} from "lucide-react";
import { canManageUsers, canWrite, roleLabel } from "@/lib/users";

// Import Views
import { DashboardView } from "@/components/DashboardView";
import { ReportView } from "@/components/ReportView";
import { TransactionForm } from "@/components/TransactionForm";
import { BanksView } from "@/components/BanksView";
import { PortfolioView } from "@/components/PortfolioView";
import { EcommerceView } from "@/components/EcommerceView";
import { SubscriptionView } from "@/components/SubscriptionView";
import { InventoryView } from "@/components/InventoryView";
import { BudgetView } from "@/components/BudgetView";
import { ConfigView } from "@/components/ConfigView";
import { InstallmentView } from "@/components/InstallmentView";
import { PocketView } from "@/components/PocketView";
import { UserManagementView } from "@/components/UserManagementView";
import { CustomConfirmAlert } from "@/components/ui/CustomConfirmAlert";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { ChangePasswordScreen } from "@/components/auth/ChangePasswordScreen";

export default function Page() {
  const {
    user,
    loading,
    syncing,
    error,
    logout,
    refreshData,
    hideNumbers,
    toggleHideNumbers,
  } = useAppState();

  const [activeTab, setActiveTab] = useState("dashboard");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isSuperadmin = canManageUsers(user?.role);
  const readOnly = !!user && !canWrite(user.role);

  // Tab definitions
  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "report", label: "Laporan Kategori", icon: FileText },
    ...(readOnly ? [] : [{ id: "input", label: "Catat Transaksi", icon: PlusCircle }]),
    { id: "bank", label: "Rekening Bank", icon: Wallet },
    { id: "portfolio", label: "Portofolio Aset", icon: PieChart },
    { id: "ecommerce", label: "E-Commerce", icon: ShoppingBag },
    { id: "subscription", label: "Tagihan Langganan", icon: Calendar },
    { id: "installment", label: "Cicilan & Hutang", icon: Landmark },
    { id: "pocket", label: "Pos Alokasi", icon: Split },
    { id: "inventory", label: "Inventaris Barang", icon: Package },
    { id: "budget", label: "Anggaran Kategori", icon: PiggyBank },
    ...(isSuperadmin ? [{ id: "users", label: "Kelola User", icon: Users }] : []),
    { id: "configuration", label: "Pengaturan & Kategori", icon: Settings },
  ];

  // Loading Screen
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-white font-sans">
        <div className="relative flex items-center justify-center">
          <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <Wallet className="absolute w-6 h-6 text-emerald-400" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-widest text-slate-400 animate-pulse">
          Memuat Smart Wallet...
        </p>
      </div>
    );
  }

  // Belum login
  if (!user) return <LoginScreen />;

  // Login dengan password lemah: wajib ganti dulu (server juga menolak API data)
  if (user.mustChangePassword) return <ChangePasswordScreen />;

  // Active View Renderer
  const renderActiveView = () => {
    switch (activeTab) {
      case "dashboard":
        return <DashboardView onSwitchTab={(tab) => setActiveTab(tab)} />;
      case "report":
        return <ReportView />;
      case "input":
        return <TransactionForm />;
      case "bank":
        return <BanksView />;
      case "portfolio":
        return <PortfolioView />;
      case "ecommerce":
        return <EcommerceView />;
      case "subscription":
        return <SubscriptionView />;
      case "installment":
        return <InstallmentView />;
      case "pocket":
        return <PocketView />;
      case "inventory":
        return <InventoryView />;
      case "budget":
        return <BudgetView />;
      case "users":
        return isSuperadmin ? <UserManagementView /> : <DashboardView onSwitchTab={(tab) => setActiveTab(tab)} />;
      case "configuration":
        return <ConfigView />;
      default:
        return <DashboardView onSwitchTab={(tab) => setActiveTab(tab)} />;
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50/50 font-sans text-slate-800">
      {/* SIDEBAR — Desktop */}
      <aside className={`hidden lg:flex flex-col bg-slate-900 border-r border-slate-800 text-slate-400 shrink-0 select-none transition-all duration-300 ease-in-out ${isSidebarCollapsed ? "w-20" : "w-72"}`}>
        {/* Brand */}
        <div className={`p-4 border-b border-slate-800 flex items-center justify-between ${isSidebarCollapsed ? "flex-col gap-4 py-6" : ""}`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl shadow-md shadow-emerald-500/20 text-white animate-float">
              <Wallet className="w-5 h-5" />
            </div>
            {!isSidebarCollapsed && (
              <div className="animate-scale-in">
                <h2 className="text-base font-black text-white tracking-tight">Smart Wallet</h2>
              </div>
            )}
          </div>

          <div className={`flex items-center gap-1.5 ${isSidebarCollapsed ? "flex-col" : ""}`}>
            {/* Sync indicator */}
            <button
              onClick={() => refreshData()}
              disabled={syncing}
              className={`p-1.5 rounded-lg border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-500 hover:text-white transition-all ${
                syncing ? "animate-spin text-emerald-400" : ""
              }`}
              title="Sinkronisasi Data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            {/* Sembunyikan / tampilkan nominal */}
            <button
              onClick={toggleHideNumbers}
              className={`p-1.5 rounded-lg border transition-all ${
                hideNumbers
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                  : "border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-500 hover:text-white"
              }`}
              title={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"}
              aria-pressed={hideNumbers}
            >
              {hideNumbers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            {/* Collapse toggle button */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="p-1.5 rounded-lg border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-500 hover:text-white transition-all"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 px-3 py-6 space-y-1.5 overflow-y-auto custom-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center rounded-xl text-xs font-bold transition-all duration-200 group relative ${
                  isSidebarCollapsed ? "justify-center p-3" : "gap-3.5 px-4 py-3"
                } ${
                  isActive
                    ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20"
                    : "hover:bg-slate-800 hover:text-white hover:scale-[1.02] active:scale-[0.98]"
                }`}
                title={isSidebarCollapsed ? tab.label : undefined}
              >
                <Icon className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? "text-white" : "text-slate-400 group-hover:text-white"}`} />
                {!isSidebarCollapsed && <span className="animate-scale-in">{tab.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* User profile & Logout */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/20">
          <div className={`flex items-center justify-between ${isSidebarCollapsed ? "flex-col gap-4" : "px-2"}`}>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <UserIcon className="w-3.5 h-3.5" />
              </div>
              {!isSidebarCollapsed && (
                <div className="text-left leading-none animate-scale-in">
                  <p className="text-xs font-bold text-white truncate max-w-[120px]">
                    {user.username}
                  </p>
                  <span className="text-[8px] uppercase tracking-wider text-slate-500 font-bold">
                    {roleLabel(user.role)}
                  </span>
                </div>
              )}
            </div>

            <button
              onClick={() => logout()}
              className="p-1.5 rounded-lg border border-slate-800 hover:border-rose-800/40 hover:bg-rose-500/10 text-slate-500 hover:text-rose-400 transition-all hover:scale-105 active:scale-95"
              title="Keluar"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE HEADER & MOBILE MENU */}
      <div className="lg:hidden fixed top-0 inset-x-0 h-16 bg-slate-900 border-b border-slate-800 text-white z-50 flex items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg text-white">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="text-sm font-black tracking-tight">Smart Wallet</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => refreshData()}
            disabled={syncing}
            className={`p-2 rounded-lg border border-slate-800 bg-slate-950/40 ${
              syncing ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={toggleHideNumbers}
            className={`p-2 rounded-lg border ${
              hideNumbers
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                : "border-slate-800 bg-slate-950/40 text-slate-400 hover:text-white"
            }`}
            title={hideNumbers ? "Tampilkan nominal" : "Sembunyikan nominal"}
            aria-pressed={hideNumbers}
          >
            {hideNumbers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 rounded-lg border border-slate-800 bg-slate-950/40 text-slate-400 hover:text-white"
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-45 pt-16 flex flex-col justify-between">
          <div className="flex-1 px-4 py-6 overflow-y-auto space-y-1 bg-slate-900 text-slate-400">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                    isActive ? "bg-emerald-600 text-white shadow-md" : "hover:bg-slate-800"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="bg-slate-950 p-4 border-t border-slate-800 flex items-center justify-between text-slate-400">
            <div className="flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-emerald-400" />
              <div className="text-left">
                <p className="text-xs font-bold text-white leading-tight">{user.username}</p>
                <span className="text-[8px] uppercase tracking-wider text-slate-500">{roleLabel(user.role)}</span>
              </div>
            </div>
            <button
              onClick={() => {
                logout();
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center gap-2 text-xs font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col min-h-screen pt-16 lg:pt-0 overflow-x-hidden">
        {/* Custom Confirmation & Alert Dialog Overlay */}
        <CustomConfirmAlert />

        {/* Global Error Banner */}
        {error && (
          <div className="bg-rose-500 text-white text-xs font-bold px-6 py-3 flex justify-between items-center animate-pulse">
            <span>⚠️ {error}</span>
            <button
              onClick={() => refreshData()}
              className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded border border-white/10 uppercase tracking-widest font-black text-[9px]"
            >
              Ulangi Sync
            </button>
          </div>
        )}

        {/* Viewer: mode lihat saja (penyimpanan juga ditolak di server) */}
        {readOnly && (
          <div className="bg-amber-50 border-b border-amber-100 text-amber-800 text-xs font-bold px-6 py-2.5 flex items-center gap-2">
            <Eye className="w-3.5 h-3.5 shrink-0" />
            Mode lihat saja: akun Viewer tidak bisa menambah, mengubah, atau menghapus data.
          </div>
        )}

        {/* View Content Wrapper */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Active View */}
          <div key={activeTab} className="animate-fade-in-up">
            {renderActiveView()}
          </div>
        </div>


      </main>
    </div>
  );
}
