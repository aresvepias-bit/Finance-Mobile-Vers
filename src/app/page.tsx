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
    { id: "report", label: "Laporan kategori", icon: FileText },
    { id: "history", label: "Riwayat transaksi", icon: History },
    ...(readOnly
      ? []
      : [
          { id: "input", label: "Catat transaksi", icon: PlusCircle },
          { id: "import", label: "Import Gojek", icon: FileUp },
        ]),
    { id: "bank", label: "Rekening bank", icon: Wallet },
    { id: "portfolio", label: "Portofolio aset", icon: PieChart },
    { id: "ecommerce", label: "E-commerce", icon: ShoppingBag },
    { id: "subscription", label: "Tagihan langganan", icon: Calendar },
    { id: "installment", label: "Cicilan & hutang", icon: Landmark },
    { id: "pocket", label: "Pos alokasi", icon: Split },
    { id: "inventory", label: "Inventaris barang", icon: Package },
    { id: "budget", label: "Anggaran kategori", icon: PiggyBank },
    ...(isSuperadmin ? [{ id: "users", label: "Kelola user", icon: Users }] : []),
    { id: "configuration", label: "Pengaturan & kategori", icon: Settings },
  ];

  // Loading Screen
  if (loading) {
    return (
      <div role="status" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-fg">
        <div className="size-8 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-sm text-fg-secondary">Memuat Smart Wallet...</p>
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
    <div className="flex min-h-screen bg-background font-sans text-fg">
      <AppNavigation tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {/* MAIN CONTENT AREA */}
      <main className="min-w-0 flex-1 flex flex-col min-h-dvh pt-[calc(4rem+env(safe-area-inset-top))] lg:pt-0 overflow-x-hidden">
        {/* Custom Confirmation & Alert Dialog Overlay */}
        <CustomConfirmAlert />
        <AiChat />

        {/* Global Error Banner */}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 border-b border-line bg-surface px-6 py-3 text-sm text-danger">
            <span>{error}</span>
            <button
              onClick={() => refreshData()}
              className="shrink-0 rounded-xl border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-fg hover:bg-surface-muted"
            >
              Coba sinkron lagi
            </button>
          </div>
        )}

        {/* Viewer: mode lihat saja (penyimpanan juga ditolak di server) */}
        {readOnly && (
          <div className="flex items-center gap-2 border-b border-line bg-surface px-6 py-2.5 text-sm text-fg-secondary">
            <Eye className="size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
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
