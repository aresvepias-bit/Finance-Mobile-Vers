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
  Landmark,
  Split,
  Eye,
  FileText,
  Users,
  FileUp,
  History,
} from "lucide-react";
import { canManageUsers, canWrite } from "@/lib/users";

import { AppNavigation } from "@/components/AppNavigation";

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
import { ImportGojekView } from "@/components/ImportGojekView";
import { HistoryView } from "@/components/HistoryView";
import { AiChat } from "@/components/ai/AiChat";
import { CustomConfirmAlert } from "@/components/ui/CustomConfirmAlert";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { ChangePasswordScreen } from "@/components/auth/ChangePasswordScreen";

export default function Page() {
  const {
    user,
    loading,
    error,
    refreshData,
  } = useAppState();

  const [activeTab, setActiveTab] = useState("dashboard");

  const isSuperadmin = canManageUsers(user?.role);
  const readOnly = !!user && !canWrite(user.role);

  // Tab definitions
  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "report", label: "Laporan Kategori", icon: FileText },
    { id: "history", label: "Riwayat Transaksi", icon: History },
    ...(readOnly
      ? []
      : [
          { id: "input", label: "Catat Transaksi", icon: PlusCircle },
          { id: "import", label: "Import Gojek", icon: FileUp },
        ]),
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
      case "history":
        return <HistoryView />;
      case "import":
        return readOnly ? <DashboardView onSwitchTab={(tab) => setActiveTab(tab)} /> : <ImportGojekView />;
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
      <AppNavigation tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {/* MAIN CONTENT AREA */}
      <main className="min-w-0 flex-1 flex flex-col min-h-dvh pt-[calc(4rem+env(safe-area-inset-top))] lg:pt-0 overflow-x-hidden">
        {/* Custom Confirmation & Alert Dialog Overlay */}
        <CustomConfirmAlert />
        <AiChat />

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
