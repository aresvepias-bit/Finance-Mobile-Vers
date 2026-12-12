"use client";

import React, { useState, useMemo } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useAppState, useWalletScope } from "@/hooks/useAppState";
import { WalletSwitcher } from "./ui/WalletSwitcher";
import { computeBudgetUsage, formatMonthLabel, getBudgetStatus, BUDGET_STATUS_LABEL } from "@/lib/budgets";
import { daysUntil, formatDueLabel, getNextDueDate } from "@/lib/bills";
import { computeInstallment, summarizeInstallments } from "@/lib/installments";
import { allocatedForMonth, monthSurplus } from "@/lib/pockets";
import { CategoryIcon, getCategoryColor } from "./ui/categoryVisuals";
import { isReimburseTransaction } from "@/lib/categories";
import { computeReimburseCoverage } from "@/lib/reimburse";
import { summarizeWallets } from "@/lib/walletSummary";
import { WalletBreakdown } from "./dashboard/WalletBreakdown";
import {
  accents,
  Bar,
  clampPct,
  CountUp,
  DetailButton,
  Donut,
  Empty,
  focus,
  Help,
  inView,
  MetricCard,
  palette,
  panel,
  Ping,
  Ring,
  rise,
  SectionTitle,
  slideIn,
  stagger,
  StatList,
  StatRow,
  type Tone,
} from "./dashboard/motionKit";
import {
  AlertTriangle,
  ArrowDown,
  Briefcase,
  Calendar,
  CheckCircle2,
  CreditCard,
  HeartPulse,
  Info,
  Landmark,
  PieChart,
  PiggyBank,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];

const darkSelect =
  "h-10 cursor-pointer rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white outline-none transition hover:bg-white/15 focus-visible:border-emerald-300 [&>option]:text-slate-900";

export function DashboardView({ onSwitchTab }: { onSwitchTab: (tab: string) => void }) {
  const {
    categories,
    budgets,
    pockets,
    formatRp,
    walletFilter,
    setWalletFilter,
    wallets,
    hideNumbers,
    syncing,
    refreshData,
    settings,
    banks: allBanks,
    transactions: allTransactions,
    deposits: allDeposits,
    cryptos: allCryptos,
  } = useAppState();
  // Data mengikuti dompet yang dipilih (Semua / Pribadi / Kontrakan / ...)
  const { banks, transactions, deposits, cryptos, ecommerce, subscriptions, installments } = useWalletScope();

  const [selectedMonth, setSelectedMonth] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"));
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [checkedAt, setCheckedAt] = useState(() => new Date());

  const periodString = `${selectedYear}-${selectedMonth}`;
  const monthLabel = new Date(parseInt(selectedYear), parseInt(selectedMonth) - 1).toLocaleString("id-ID", {
    month: "long",
    year: "numeric",
  });
  const yearOptions = useMemo(() => {
    const now = new Date().getFullYear();
    const years: string[] = [];
    for (let y = Math.min(2024, now); y <= now + 1; y++) years.push(String(y));
    return years;
  }, []);

  // Format yang ikut mode sembunyi nominal
  const pct = (v: number) => (hideNumbers ? "••%" : `${Math.round(v)}%`);
  const signedRp = (v: number) => `${v > 0 && !hideNumbers ? "+" : ""}${formatRp(v)}`;
  const barValue = (v: number) => (hideNumbers ? 0 : v);

  // Statistik bulanan (transfer antar rekening tidak dihitung).
  // Reimburse kantor dipisah dari pemasukan, tapi tetap ikut arus kas.
  const stats = useMemo(() => {
    let income = 0;
    let reimburse = 0;
    let expense = 0;
    let savingsDiscount = 0;
    const catSpend: Record<string, number> = {};

    transactions.forEach((t) => {
      const tMonth = t.date ? t.date.slice(0, 7) : "";
      if (tMonth !== periodString) return;

      const amt = Number(t.amount) || 0;
      const disc = Number(t.discount) || 0;
      const isTransfer =
        t.category === "Transfer Masuk" ||
        t.category === "Transfer Keluar" ||
        t.categoryName === "Transfer Masuk" ||
        t.categoryName === "Transfer Keluar";

      if (isReimburseTransaction(t)) {
        reimburse += amt;
      } else if (t.type === "income") {
        if (!isTransfer) income += amt;
      } else if (t.type === "expense") {
        if (!isTransfer) {
          expense += amt;
          savingsDiscount += disc;
          const cat = t.categoryName || t.category || "Lainnya";
          catSpend[cat] = (catSpend[cat] || 0) + amt;
        }
      }
    });

    const cashflow = income + reimburse - expense;
    const savingRate = income > 0 ? Math.round((cashflow / income) * 100) : 0;
    return { income, reimburse, expense, savingsDiscount, cashflow, savingRate, catSpend };
  }, [transactions, periodString]);

  // Reimburse kantor: biaya kerja (dicentang) dihitung urut tanggal sampai limit bulanan habis
  const reimburseCover = useMemo(
    () => computeReimburseCoverage(transactions, settings.reimburseLimit).months[periodString] ?? null,
    [transactions, settings.reimburseLimit, periodString]
  );

  // Ringkasan per dompet: hanya saat melihat "Semua" dan ada lebih dari satu dompet
  const walletSummaries = useMemo(
    () =>
      walletFilter === "all" && wallets.length > 1
        ? summarizeWallets({
            wallets,
            banks: allBanks,
            transactions: allTransactions,
            deposits: allDeposits,
            cryptos: allCryptos,
            month: periodString,
          })
        : [],
    [walletFilter, wallets, allBanks, allTransactions, allDeposits, allCryptos, periodString]
  );

  // Aset & hutang
  const bankStats = useMemo(() => {
    let cash = 0;
    let cardDebt = 0;

    banks.forEach((b) => {
      const bal = Number(b.currentBalance) || 0;
      const isDebt = b.account_type === "paylater" || b.account_type === "credit_card";
      if (isDebt) {
        if (bal < 0) cardDebt += Math.abs(bal);
      } else {
        cash += bal;
      }
    });

    const activeDeposits = deposits
      .filter((d) => d.status === "active")
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const activeCryptos = cryptos.reduce((sum, c) => sum + (Number(c.value_idr) || 0), 0);

    // Sisa hutang cicilan (KPR, kendaraan, dll) ditampilkan terpisah: tidak masuk Total Hutang
    // maupun Kekayaan bersih, karena aset yang dibeli (rumah, kendaraan) juga tidak dicatat sebagai aset.
    const inst = summarizeInstallments(installments);
    const totalAssets = cash + activeDeposits + activeCryptos;
    const totalDebt = cardDebt;

    return {
      cash,
      totalAssets,
      totalDebt,
      cardDebt,
      installmentDebt: inst.remainingDebt,
      installmentMonthly: inst.monthlyTotal,
      installmentCount: inst.activeCount,
      activeDeposits,
      activeCryptos,
      netWorth: totalAssets - totalDebt,
    };
  }, [banks, deposits, cryptos, installments]);

  // Skor kesehatan keuangan
  const health = useMemo(() => {
    let score = 50;
    score += Math.min(30, stats.savingRate);

    // Rasio hutang: saldo paylater/CC + cicilan per bulan (bukan sisa KPR total) dibanding pemasukan
    const monthlyDebtLoad = bankStats.cardDebt + bankStats.installmentMonthly;
    const dti = stats.income > 0 ? monthlyDebtLoad / stats.income : monthlyDebtLoad > 0 ? 1 : 0;
    score -= Math.min(25, Math.round(dti * 50));
    score = Math.max(10, Math.min(100, score));

    let badge = "Waspada";
    let tone: Tone = "amber";
    let tip = "Pengeluaran atau hutang cukup tinggi dibanding pemasukan.";
    if (score >= 80) {
      badge = "Sangat sehat";
      tone = "emerald";
      tip = "Kondisi keuangan sangat sehat. Pertahankan rasio menabung lo.";
    } else if (score >= 60) {
      badge = "Stabil";
      tone = "sky";
      tip = "Keuangan stabil. Kurangi cicilan/paylater untuk skor lebih tinggi.";
    }
    return { score, badge, tone, tip, dti: Math.round(dti * 100) };
  }, [stats.savingRate, stats.income, bankStats.cardDebt, bankStats.installmentMonthly]);

  // Ramalan arus kas sampai akhir bulan
  const forecast = useMemo(() => {
    const today = new Date();
    const isCurrentMonth =
      today.getFullYear().toString() === selectedYear && String(today.getMonth() + 1).padStart(2, "0") === selectedMonth;

    if (!isCurrentMonth) {
      return {
        val: stats.cashflow,
        pct: stats.income > 0 ? Math.round((stats.cashflow / stats.income) * 100) : 0,
        projected: false,
        desc: "Bulan ini bukan bulan berjalan, jadi angka ini adalah hasil akhir periode terpilih.",
      };
    }

    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const currentDay = today.getDate();
    const avgDailyExpense = currentDay > 0 ? stats.expense / currentDay : 0;
    const projectedExpense = avgDailyExpense * daysInMonth;
    const projectedCashflow = stats.income + stats.reimburse - projectedExpense;

    return {
      val: projectedCashflow,
      pct: stats.income > 0 ? Math.round((projectedCashflow / stats.income) * 100) : 0,
      projected: true,
      desc:
        projectedCashflow < 0
          ? "Kalau tren belanja harian berlanjut, pengeluaran akan melebihi pemasukan bulan ini."
          : "Tren belanja aman. Diproyeksikan kas lo masih positif sampai akhir bulan.",
    };
  }, [stats.cashflow, stats.income, stats.reimburse, stats.expense, selectedMonth, selectedYear]);

  // Budget (logika sama dengan halaman Budget, termasuk budget subkategori)
  const budgetUsage = useMemo(
    () => computeBudgetUsage(budgets, transactions, categories, periodString),
    [budgets, transactions, categories, periodString]
  );
  const hasBudget = budgetUsage.totalLimit > 0;
  const budgetUsagePercentage = budgetUsage.usagePct;

  // Kategori paling kritis (persentase terpakai tertinggi)
  const criticalBudgets = useMemo(() => {
    const ratio = (spent: number, limit: number) => (limit > 0 ? spent / limit : 0);
    return [...budgetUsage.groups].sort((a, b) => ratio(b.spent, b.limit) - ratio(a.spent, a.limit)).slice(0, 4);
  }, [budgetUsage.groups]);

  // Sisa hari di periode terpilih (null bila bulan sudah lewat)
  const daysLeftInPeriod = useMemo(() => {
    const now = new Date();
    const y = parseInt(selectedYear, 10);
    const m = parseInt(selectedMonth, 10);
    const daysInMonth = new Date(y, m, 0).getDate();
    const curKey = now.getFullYear() * 12 + now.getMonth();
    const selKey = y * 12 + (m - 1);
    if (selKey < curKey) return null;
    if (selKey > curKey) return daysInMonth;
    return daysInMonth - now.getDate() + 1;
  }, [selectedMonth, selectedYear]);

  // Komposisi pengeluaran: 5 kategori terbesar + sisanya digabung
  const categoryBreakdown = useMemo(() => {
    const sorted = Object.entries(stats.catSpend)
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((s, x) => s + x.amount, 0);
    return rest > 0 ? [...top, { name: `Lainnya (${sorted.length - 5} kategori)`, amount: rest }] : top;
  }, [stats.catSpend]);

  // Tagihan aktif, diurutkan dari jatuh tempo terdekat
  const upcomingBills = useMemo(() => {
    const subs = subscriptions
      .filter((s) => s.status === "active" && s.due_date)
      .map((s) => {
        const next = getNextDueDate(s.due_date, s.billing_cycle);
        return {
          id: s.id as string,
          name: s.name as string,
          amount: Number(s.amount),
          billing_cycle: s.billing_cycle as string,
          kind: s.billing_cycle === "yearly" ? "Tahunan" : "Bulanan",
          next,
          daysLeft: next ? daysUntil(next) : 9999,
        };
      });
    const inst = installments
      .map((i) => ({ i, c: computeInstallment(i) }))
      .filter(({ c }) => !c.isPaidOff && c.nextDueDate)
      .map(({ i, c }) => ({
        id: i.id,
        name: i.name,
        amount: c.monthly,
        billing_cycle: "monthly",
        kind: `Cicilan ke-${c.nextPeriod}/${i.tenor_months}`,
        next: c.nextDueDate,
        daysLeft: c.daysUntilNext ?? 9999,
      }));
    return [...subs, ...inst].sort((a, b) => a.daysLeft - b.daysLeft);
  }, [subscriptions, installments]);

  const monthlyBillsTotal = useMemo(
    () =>
      upcomingBills.reduce(
        (sum, s) => sum + (s.billing_cycle === "yearly" ? Number(s.amount) / 12 : Number(s.amount)),
        0
      ),
    [upcomingBills]
  );

  // Insight otomatis (maks. 4)
  const insights = useMemo(() => {
    const list: { tone: "danger" | "warning" | "info" | "success"; text: string; tab?: string }[] = [];

    const over = budgetUsage.groups.filter((g) => getBudgetStatus(g.spent, g.limit) === "over");
    const warn = budgetUsage.groups.filter((g) => getBudgetStatus(g.spent, g.limit) === "warning");
    if (over.length > 0) {
      const g = over[0];
      list.push({
        tone: "danger",
        tab: "budget",
        text: `${g.rootName} melewati budget ${formatRp(g.spent - g.limit)}${over.length > 1 ? ` (+${over.length - 1} kategori lain over)` : ""}.`,
      });
    }
    if (warn.length > 0) {
      const g = warn[0];
      list.push({
        tone: "warning",
        tab: "budget",
        text: `${g.rootName} sudah terpakai ${pct((g.spent / g.limit) * 100)}, sisa ${formatRp(g.limit - g.spent)}.`,
      });
    }

    const dueSoon = upcomingBills.filter((b) => b.daysLeft <= 7);
    if (dueSoon.length > 0) {
      const b = dueSoon[0];
      list.push({
        tone: b.daysLeft < 0 ? "danger" : "warning",
        tab: "subscription",
        text:
          b.daysLeft < 0
            ? `Tagihan ${b.name} (${formatRp(Number(b.amount))}) sudah lewat jatuh tempo ${Math.abs(b.daysLeft)} hari!`
            : `Tagihan ${b.name} (${formatRp(Number(b.amount))}) jatuh tempo ${formatDueLabel(b.daysLeft).toLowerCase()}.`,
      });
    }

    const unbudgetedTotal = budgetUsage.unbudgeted.reduce((s, u) => s + u.spent, 0);
    if (unbudgetedTotal > 0) {
      list.push({
        tone: "info",
        tab: "budget",
        text: `${formatRp(unbudgetedTotal)} pengeluaran belum punya budget (${budgetUsage.unbudgeted
          .slice(0, 2)
          .map((u) => u.rootName)
          .join(", ")}).`,
      });
    }

    // Sisa gaji yang belum dibagi ke pos alokasi
    if (pockets.length > 0) {
      const unallocated = monthSurplus(transactions, periodString).surplus - allocatedForMonth(pockets, periodString);
      if (unallocated > 0) {
        list.push({ tone: "info", tab: "pocket", text: `${formatRp(unallocated)} sisa bulan ini belum dialokasikan ke pos.` });
      }
    }

    if (stats.income === 0) {
      list.push({ tone: "info", tab: "input", text: "Belum ada pemasukan tercatat periode ini. Catat pemasukan untuk menghitung rasio menabung." });
    } else if (stats.cashflow < 0) {
      list.push({ tone: "danger", text: `Pengeluaran melebihi pemasukan sebesar ${formatRp(Math.abs(stats.cashflow))}.` });
    } else if (stats.savingRate >= 20) {
      list.push({ tone: "success", text: `Rasio menabung ${pct(stats.savingRate)} (${formatRp(stats.cashflow)}), di atas target ideal 20%.` });
    } else {
      list.push({
        tone: "warning",
        text: `Rasio menabung ${pct(stats.savingRate)}. Hemat ${formatRp(stats.income * 0.2 - stats.cashflow)} lagi untuk capai 20%.`,
      });
    }

    return list.slice(0, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgetUsage, upcomingBills, pockets, transactions, periodString, stats.income, stats.cashflow, stats.savingRate, formatRp, hideNumbers]);

  const attentionCount = insights.filter((i) => i.tone === "danger" || i.tone === "warning").length;

  // E-commerce bulan terpilih
  const ecomMonthlyTotal = useMemo(
    () =>
      ecommerce
        .filter((e) => e.date && e.date.slice(0, 7) === periodString)
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [ecommerce, periodString]
  );

  const sisaBudget = hasBudget ? budgetUsage.totalLimit - budgetUsage.totalSpent : stats.cashflow;
  const dailyAllowance =
    hasBudget && daysLeftInPeriod !== null ? Math.max(0, Math.floor(sisaBudget / daysLeftInPeriod)) : null;
  const expenseOfIncome = stats.income > 0 ? (stats.expense / stats.income) * 100 : stats.expense > 0 ? 100 : 0;

  const handleRefresh = async () => {
    await refreshData();
    setCheckedAt(new Date());
  };

  const insightStyle = {
    danger: { icon: AlertTriangle, box: "border-rose-200 bg-rose-50/60", iconCls: "bg-rose-100 text-rose-600" },
    warning: { icon: AlertTriangle, box: "border-amber-200 bg-amber-50/60", iconCls: "bg-amber-100 text-amber-700" },
    info: { icon: Info, box: "border-slate-200 bg-slate-50/60", iconCls: "bg-sky-100 text-sky-700" },
    success: { icon: CheckCircle2, box: "border-emerald-200 bg-emerald-50/60", iconCls: "bg-emerald-100 text-emerald-700" },
  } as const;

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <WalletSwitcher />

        {/* ① HERO */}
        <motion.section
          variants={stagger(0.08)}
          initial="hidden"
          animate="show"
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 text-white shadow-xl shadow-slate-900/10 sm:p-8"
        >
          {/* Ornamen dekoratif */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full border-2 border-dashed border-emerald-200/15"
            animate={{ rotate: 360 }}
            transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
          />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 left-1/3 size-64 rounded-full bg-emerald-400/10 blur-3xl"
            animate={{ x: [0, 40, 0], y: [0, -20, 0] }}
            transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent"
            initial={{ x: "-150%" }}
            animate={{ x: "350%" }}
            transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 7, ease: "easeInOut" }}
          />

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <motion.p variants={rise} className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
                <Ping className="bg-emerald-300" dot="bg-emerald-400" />
                Ringkasan {monthLabel}
                {walletFilter !== "all" && (
                  <span className="rounded-md bg-white/10 px-2 py-0.5 normal-case tracking-normal text-white">Dompet {walletFilter}</span>
                )}
              </motion.p>
              <motion.div variants={rise} className="mt-4">
                <div className="flex items-center gap-1 text-sm text-white/60">
                  Kekayaan bersih
                  <Help label="Kekayaan bersih" tone="dark">
                    Saldo rekening & e-wallet + deposito aktif + kripto, dikurangi saldo minus paylater/kartu kredit. Sisa cicilan
                    (KPR, kendaraan, dll) ditampilkan terpisah di panel Cicilan & KPR karena rumah/kendaraannya juga tidak dihitung
                    sebagai aset. Tidak terpengaruh pilihan bulan.
                  </Help>
                </div>
                <h1 className="mt-1 truncate text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
                  <CountUp value={bankStats.netWorth} format={formatRp} />
                </h1>
              </motion.div>
              <motion.p variants={rise} className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
                <span>
                  Aset <span className="font-semibold text-white">{formatRp(bankStats.totalAssets)}</span>
                </span>
                <span>
                  Hutang kartu <span className="font-semibold text-amber-200">{formatRp(bankStats.totalDebt)}</span>
                </span>
                {bankStats.installmentDebt > 0 && (
                  <span>
                    Sisa cicilan <span className="font-semibold text-white/80">{formatRp(bankStats.installmentDebt)}</span>
                  </span>
                )}
                <span>{banks.length} akun</span>
              </motion.p>
            </div>

            <motion.div variants={rise} className="flex flex-col items-start gap-2 lg:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="dash-month">Bulan</label>
                <select id="dash-month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className={darkSelect}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={String(i + 1).padStart(2, "0")}>
                      {m}
                    </option>
                  ))}
                </select>
                <label className="sr-only" htmlFor="dash-year">Tahun</label>
                <select id="dash-year" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className={darkSelect}>
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={syncing}
                  onClick={handleRefresh}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-200 disabled:opacity-60"
                >
                  <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
                  Perbarui
                </motion.button>
              </div>
              <AnimatePresence mode="wait">
                <motion.span
                  key={checkedAt.getTime()}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.2 }}
                  className="text-[11px] text-white/50"
                >
                  {syncing
                    ? "Memuat data terbaru..."
                    : `Diperbarui ${checkedAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`}
                </motion.span>
              </AnimatePresence>
            </motion.div>
          </div>

          <motion.div
            variants={rise}
            className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5"
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/60">
              <span className="flex items-center gap-1">
                Arus kas bulan ini
                <span className={`font-semibold tabular-nums ${stats.cashflow >= 0 ? "text-emerald-200" : "text-rose-300"}`}>
                  <CountUp value={stats.cashflow} format={signedRp} />
                </span>
                <Help label="Arus kas" tone="dark">
                  Pemasukan + reimburse kantor − pengeluaran di bulan terpilih. Transfer antar rekening sendiri tidak dihitung.
                </Help>
              </span>
              <span>
                Rasio menabung <span className="font-semibold text-white">{pct(stats.savingRate)}</span>
              </span>
            </div>
            {attentionCount > 0 ? (
              <button
                type="button"
                onClick={() => document.getElementById("perlu-perhatian")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-300/20 focus-visible:outline-2 focus-visible:outline-amber-200"
              >
                <Ping />
                {attentionCount} hal perlu ditinjau
                <ArrowDown className="size-3.5" />
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-200">
                <CheckCircle2 className="size-4" /> Semua aman bulan ini
              </span>
            )}
          </motion.div>
        </motion.section>

        {walletSummaries.length > 1 && (
          <WalletBreakdown
            summaries={walletSummaries}
            monthLabel={monthLabel}
            formatRp={formatRp}
            hideNumbers={hideNumbers}
            onPick={(w) => {
              setWalletFilter(w);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {/* ② KPI */}
        <motion.div
          variants={stagger(0.08, 0.15)}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <MetricCard
            icon={TrendingUp}
            tone="emerald"
            label="Pemasukan"
            value={<CountUp value={stats.income} format={formatRp} />}
            description={stats.reimburse > 0 ? "Gaji & pemasukan lain, di luar reimburse." : "Gaji & pemasukan lain bulan ini."}
            help="Total transaksi bertipe pemasukan di bulan terpilih. Tidak termasuk Transfer Masuk dan kategori Reimburse Kantor (dipisah karena itu penggantian biaya, bukan penghasilan). Rasio menabung dihitung dari angka ini."
            onOpen={() => onSwitchTab("report")}
            progress={barValue(clampPct(stats.savingRate))}
            progressLabel="Disisihkan dari pemasukan"
            progressText={stats.income > 0 ? pct(stats.savingRate) : "—"}
            footer={
              <>
                {stats.reimburse > 0 && (
                  <span>
                    Reimburse kantor <span className="font-semibold text-emerald-700">+{formatRp(stats.reimburse)}</span>
                  </span>
                )}
                <span>
                  Arus kas{" "}
                  <span className={`font-semibold ${stats.cashflow >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {signedRp(stats.cashflow)}
                  </span>
                </span>
              </>
            }
          />
          <MetricCard
            icon={TrendingDown}
            tone="rose"
            label="Pengeluaran"
            value={<CountUp value={stats.expense} format={formatRp} />}
            description="Belanja bulan ini di luar transfer."
            help="Total transaksi bertipe pengeluaran di bulan terpilih, tanpa Transfer Keluar. Bar menunjukkan porsinya terhadap pemasukan."
            onOpen={() => onSwitchTab("report")}
            progress={barValue(clampPct(expenseOfIncome))}
            progressLabel="Dari pemasukan"
            progressText={stats.income > 0 ? pct(expenseOfIncome) : "—"}
            footer={
              <>
                <span>
                  Hemat diskon <span className="font-semibold text-slate-700">{formatRp(stats.savingsDiscount)}</span>
                </span>
                <span>
                  E-commerce <span className="font-semibold text-slate-700">{formatRp(ecomMonthlyTotal)}</span>
                </span>
              </>
            }
          />
          <MetricCard
            icon={PiggyBank}
            tone={sisaBudget >= 0 ? "sky" : "rose"}
            label="Sisa Budget"
            value={<CountUp value={sisaBudget} format={signedRp} />}
            description={!hasBudget ? "Belum ada budget, jadi angka ini = arus kas." : sisaBudget < 0 ? "Over budget!" : "Sisa anggaran bulan ini."}
            help="Total limit budget bulan ini dikurangi pengeluaran yang masuk kategori ber-budget. Bila belum ada budget, yang tampil adalah arus kas."
            onOpen={() => onSwitchTab("budget")}
            progress={hasBudget ? barValue(clampPct(budgetUsagePercentage)) : undefined}
            progressLabel={hasBudget ? "Budget terpakai" : undefined}
            progressText={hasBudget ? pct(budgetUsagePercentage) : undefined}
            footer={
              !hasBudget ? (
                <span className="font-semibold text-emerald-700">Atur budget →</span>
              ) : dailyAllowance === null ? (
                <span>Periode sudah selesai</span>
              ) : (
                <span>
                  Jatah harian <span className="font-semibold text-slate-700">{formatRp(dailyAllowance)}</span> · {daysLeftInPeriod} hari lagi
                </span>
              )
            }
          />
          <MetricCard
            icon={CreditCard}
            tone="amber"
            label="Hutang Kartu & Paylater"
            value={<CountUp value={bankStats.totalDebt} format={formatRp} />}
            description="Saldo minus kartu kredit & paylater. Cicilan/KPR dipisah di panel sendiri."
            help="Total saldo minus rekening bertipe kartu kredit & paylater. Sisa cicilan (KPR dll) tidak dihitung di sini. Bar = (saldo paylater/CC + cicilan per bulan) ÷ pemasukan bulan ini, jadi beban cicilan bulanan tetap terlihat."
            onOpen={() => onSwitchTab("bank")}
            progress={barValue(clampPct(health.dti))}
            progressLabel="Beban hutang / pemasukan"
            progressText={pct(health.dti)}
            footer={
              <span>
                Cicilan <span className="font-semibold text-slate-700">{formatRp(bankStats.installmentMonthly)}</span>/bln
              </span>
            }
          />
        </motion.div>

        {/* Reimburse kantor: limit bulanan vs biaya kerja (muncul bila ada limit, reimburse, atau biaya kerja) */}
        {reimburseCover && (reimburseCover.limit > 0 || reimburseCover.cost > 0) && (
          <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Briefcase className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <h2 className="text-sm font-semibold text-slate-900">Reimburse kantor</h2>
                    <Help label="Reimburse kantor">
                      Biaya kerja = pengeluaran yang dicentang &quot;Ditanggung reimburse kantor&quot;. Dihitung urut tanggal: selama limit
                      bulan ini masih ada, ditanggung kantor; setelah limit habis, sisanya jadi tanggungan pribadi. Limit diatur di
                      menu Import Gojek; bila belum diatur, limit = reimburse yang sudah diterima bulan ini.
                    </Help>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Limit <span className="font-semibold text-slate-800">{formatRp(reimburseCover.limit)}</span>
                    {reimburseCover.limitSource === "received" ? " (reimburse diterima)" : ""} · Biaya kerja{" "}
                    <span className="font-semibold text-slate-800">{formatRp(reimburseCover.cost)}</span>
                    <span className="text-slate-400"> ({reimburseCover.count} transaksi)</span>
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  reimburseCover.personal > 0 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {reimburseCover.personal > 0
                  ? `Lewat limit ${formatRp(reimburseCover.personal)} · tanggungan lo`
                  : `Sisa limit ${formatRp(reimburseCover.remaining)}`}
              </span>
            </div>
            <Bar
              className="mt-4 h-2"
              value={barValue(reimburseCover.limit > 0 ? (reimburseCover.covered / reimburseCover.limit) * 100 : 100)}
              color={reimburseCover.personal > 0 ? accents.amber : accents.emerald}
              delay={0.3}
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              Ditanggung kantor {formatRp(reimburseCover.covered)}
              {reimburseCover.limit > 0 ? ` (${pct((reimburseCover.covered / reimburseCover.limit) * 100)} dari limit)` : ""} ·
              Reimburse diterima {formatRp(reimburseCover.received)}
            </p>
          </motion.section>
        )}

        {/* ③ Komposisi + ④ Prioritas */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <motion.section variants={rise} {...inView} className={`${panel} group/section p-5 sm:p-6 lg:col-span-2`}>
            <SectionTitle
              icon={PieChart}
              title="Ke mana uang lo pergi"
              subtitle={`Komposisi pengeluaran ${monthLabel}`}
              help="Pengeluaran bulan terpilih dikelompokkan per kategori (tanpa transfer). Lima terbesar ditampilkan, sisanya digabung jadi Lainnya."
              action={<DetailButton onClick={() => onSwitchTab("report")}>Laporan</DetailButton>}
            />
            {hideNumbers ? (
              <Empty>Nominal sedang disembunyikan. Tekan ikon mata untuk menampilkan grafik.</Empty>
            ) : categoryBreakdown.length === 0 ? (
              <Empty>Belum ada pengeluaran tercatat di bulan ini.</Empty>
            ) : (
              <div className="flex flex-col items-center gap-8 md:flex-row md:items-center">
                <Donut
                  slices={categoryBreakdown.map((c, i) => ({ label: c.name, value: c.amount, color: palette[i % palette.length] }))}
                >
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Total</span>
                  <span className="mt-0.5 max-w-[8.5rem] truncate text-base font-semibold tabular-nums text-slate-900">
                    <CountUp value={stats.expense} format={formatRp} />
                  </span>
                  <span className="text-[10px] text-slate-400">{Object.keys(stats.catSpend).length} kategori</span>
                </Donut>
                <motion.ul variants={stagger(0.06)} {...inView} className="w-full min-w-0 flex-1 space-y-3.5">
                  {categoryBreakdown.map((cat, i) => {
                    const share = stats.expense > 0 ? (cat.amount / stats.expense) * 100 : 0;
                    return (
                      <motion.li key={cat.name} variants={rise}>
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                          <span className="flex min-w-0 items-center gap-2 text-slate-600">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: palette[i % palette.length] }} />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            <span className="font-semibold text-slate-900">{formatRp(cat.amount)}</span>
                            <span className="ml-1.5 text-slate-400">{pct(share)}</span>
                          </span>
                        </div>
                        <Bar value={share} color={palette[i % palette.length]} delay={0.1 + Math.min(i, 8) * 0.06} />
                      </motion.li>
                    );
                  })}
                </motion.ul>
              </div>
            )}
          </motion.section>

          <motion.section
            id="perlu-perhatian"
            variants={rise}
            {...inView}
            className={`${panel} group/section scroll-mt-24 p-5 sm:p-6`}
          >
            <SectionTitle
              icon={Sparkles}
              title="Perlu perhatian"
              subtitle={`${insights.length} catatan otomatis dari data lo`}
              help="Dibuat otomatis dari budget yang over/hampir habis, tagihan ≤ 7 hari, pengeluaran tanpa budget, sisa belum dialokasikan ke pos, dan rasio menabung."
            />
            <motion.ul variants={stagger(0.08)} {...inView} className="space-y-2.5">
              {insights.map((ins, i) => {
                const s = insightStyle[ins.tone];
                const urgent = ins.tone === "danger" || ins.tone === "warning";
                const content = (
                  <>
                    <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${s.iconCls}`}>
                      <s.icon className="size-3.5" />
                    </span>
                    <span className="flex-1 text-xs leading-relaxed text-slate-700">{ins.text}</span>
                    {urgent && (
                      <span className="mt-1.5">
                        <Ping
                          className={ins.tone === "danger" ? "bg-rose-400" : "bg-amber-400"}
                          dot={ins.tone === "danger" ? "bg-rose-500" : "bg-amber-500"}
                        />
                      </span>
                    )}
                  </>
                );
                return (
                  <motion.li key={i} variants={slideIn} whileHover={{ x: 3 }}>
                    {ins.tab ? (
                      <button
                        type="button"
                        onClick={() => onSwitchTab(ins.tab!)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition hover:shadow-sm ${s.box} ${focus}`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={`flex items-start gap-3 rounded-xl border p-3 ${s.box}`}>{content}</div>
                    )}
                  </motion.li>
                );
              })}
            </motion.ul>
          </motion.section>
        </div>

        {/* ⑤ Panel operasional */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {/* Kesehatan keuangan */}
          <motion.section variants={rise} {...inView} whileHover={{ y: -3 }} className={`${panel} group/section p-5 sm:p-6`}>
            <SectionTitle
              icon={HeartPulse}
              title="Kesehatan keuangan"
              help="Skor mulai dari 50, ditambah rasio menabung (maks. +30), dikurangi beban hutang bulanan ÷ pemasukan × 50 (maks. −25). Rentang 10–100."
            />
            <div className="flex items-center gap-5">
              <Ring value={hideNumbers ? 0 : health.score} color={accents[health.tone]}>
                <span className="text-2xl font-semibold tabular-nums text-slate-900">
                  <CountUp value={health.score} format={(v) => (hideNumbers ? "••" : String(v))} />
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">skor</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <span
                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    health.tone === "emerald"
                      ? "bg-emerald-50 text-emerald-700"
                      : health.tone === "sky"
                        ? "bg-sky-50 text-sky-700"
                        : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {health.badge}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{health.tip}</p>
              </div>
            </div>
            <div className="mt-4">
              <StatList>
                <StatRow label="Rasio hutang bulanan" value={pct(health.dti)} tone={health.dti > 40 ? "text-rose-600" : "text-slate-900"} />
                <StatRow
                  label="Rasio menabung"
                  value={`${pct(stats.savingRate)} · ${stats.savingRate >= 20 ? "ideal" : "di bawah 20%"}`}
                  tone={stats.savingRate >= 20 ? "text-emerald-700" : "text-rose-600"}
                />
              </StatList>
            </div>
          </motion.section>

          {/* Ramalan arus kas */}
          <motion.section
            variants={rise}
            {...inView}
            whileHover={{ y: -3 }}
            className="relative min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 to-slate-800 p-5 text-white shadow-sm sm:p-6"
          >
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -top-6 text-emerald-300/10"
              animate={{ rotate: [0, 8, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            >
              <Zap className="size-28" />
            </motion.div>
            <div className="relative flex items-center gap-1">
              <h2 className="text-sm font-semibold">Ramalan arus kas</h2>
              <Help label="Ramalan arus kas" tone="dark">
                Untuk bulan berjalan: pemasukan + reimburse kantor − (rata-rata pengeluaran harian sejauh ini × jumlah hari dalam bulan). Untuk bulan
                lain: arus kas aktual.
              </Help>
            </div>
            <p className="relative mt-0.5 text-xs text-white/50">{forecast.projected ? "Proyeksi sampai akhir bulan" : "Hasil akhir periode"}</p>
            <div className="relative mt-5 flex flex-wrap items-center gap-3">
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                <CountUp value={forecast.val} format={formatRp} />
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  forecast.val >= 0 ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-400/15 text-rose-200"
                }`}
              >
                {forecast.val >= 0 ? "Surplus" : "Defisit"}
              </span>
            </div>
            <p className="relative mt-3 text-xs leading-relaxed text-white/70">{forecast.desc}</p>
            <div className="relative mt-5">
              <div className="mb-1.5 flex justify-between text-[10px] text-white/50">
                <span>Sisa dari pemasukan</span>
                <span className="font-semibold text-white/80">
                  {stats.income <= 0 ? "—" : forecast.pct < -100 ? "minus > 100%" : pct(forecast.pct)}
                </span>
              </div>
              <Bar
                value={barValue(clampPct(forecast.pct))}
                color={forecast.val >= 0 ? "#6ee7b7" : "#fda4af"}
                track="bg-white/10"
                delay={0.3}
              />
            </div>
          </motion.section>

          {/* Penggunaan budget */}
          <motion.section
            variants={rise}
            {...inView}
            whileHover={{ y: -3 }}
            className={`${panel} group/section p-5 sm:p-6 md:col-span-2 xl:col-span-1`}
          >
            <SectionTitle
              icon={PiggyBank}
              title="Penggunaan budget"
              subtitle={<span className="capitalize">{formatMonthLabel(periodString)}</span>}
              help="Pengeluaran di kategori yang punya budget dibanding total limitnya. Daftar di bawah = kategori dengan persentase terpakai tertinggi."
              action={<DetailButton onClick={() => onSwitchTab("budget")}>{hasBudget ? "Semua" : "Atur"}</DetailButton>}
            />
            {!hasBudget ? (
              <Empty>Belum ada budget bulan ini. Pasang limit per kategori supaya pengeluaran bisa dipantau di sini.</Empty>
            ) : (
              <>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-lg font-semibold tabular-nums text-slate-900">
                    <CountUp value={budgetUsage.totalSpent} format={formatRp} />
                    <span className="text-xs font-medium text-slate-400"> / {formatRp(budgetUsage.totalLimit)}</span>
                  </p>
                  <span className={`text-sm font-semibold ${budgetUsagePercentage >= 90 ? "text-rose-600" : "text-slate-900"}`}>
                    {pct(budgetUsagePercentage)}
                  </span>
                </div>
                <Bar
                  className="mt-2 h-2"
                  value={barValue(budgetUsagePercentage)}
                  color={budgetUsagePercentage >= 90 ? accents.rose : budgetUsagePercentage >= 75 ? accents.amber : accents.emerald}
                />
                <motion.ul variants={stagger(0.06)} {...inView} className="mt-5 space-y-3.5">
                  {criticalBudgets.map((g, i) => {
                    const used = g.limit > 0 ? (g.spent / g.limit) * 100 : 0;
                    const status = getBudgetStatus(g.spent, g.limit);
                    const color = getCategoryColor(g.rootName);
                    const barColor = status === "over" ? accents.rose : status === "warning" ? accents.amber : accents.emerald;
                    const badge =
                      status === "over"
                        ? "text-rose-600 bg-rose-50"
                        : status === "warning"
                          ? "text-amber-700 bg-amber-50"
                          : "text-emerald-700 bg-emerald-50";
                    return (
                      <motion.li key={g.rootId} variants={rise} className="flex items-center gap-2.5">
                        <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ${color.chip}`}>
                          <CategoryIcon name={g.rootName} className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium text-slate-700">{g.rootName}</span>
                            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${badge}`}>
                              {pct(used)} · {BUDGET_STATUS_LABEL[status]}
                            </span>
                          </div>
                          <Bar className="mt-1.5 h-1.5" value={barValue(used)} color={barColor} delay={0.1 + i * 0.06} />
                        </div>
                      </motion.li>
                    );
                  })}
                </motion.ul>
              </>
            )}
          </motion.section>
        </div>

        {/* ⑤b Aset & tagihan */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <motion.section variants={rise} {...inView} className={`${panel} group/section p-5 sm:p-6`}>
            <SectionTitle
              icon={Wallet}
              title="Aset & kekayaan"
              subtitle="Posisi saat ini, tidak tergantung bulan"
              action={<DetailButton onClick={() => onSwitchTab("portfolio")}>Portofolio</DetailButton>}
            />
            <StatList>
              <StatRow label={`Saldo rekening & e-wallet (${banks.length} akun)`} value={formatRp(bankStats.cash)} />
              <StatRow label="Deposito aktif" value={formatRp(bankStats.activeDeposits)} />
              <StatRow label="Kripto" value={formatRp(bankStats.activeCryptos)} />
              <StatRow
                label="Paylater & kartu kredit"
                value={bankStats.cardDebt > 0 ? `−${formatRp(bankStats.cardDebt)}` : formatRp(0)}
                tone={bankStats.cardDebt > 0 ? "text-rose-600" : "text-slate-900"}
              />
              <StatRow
                strong
                label="Kekayaan bersih"
                value={<CountUp value={bankStats.netWorth} format={formatRp} />}
                tone={bankStats.netWorth >= 0 ? "text-emerald-700" : "text-rose-600"}
              />
            </StatList>
          </motion.section>

          <motion.section variants={rise} {...inView} className={`${panel} group/section p-5 sm:p-6`}>
            <SectionTitle
              icon={Calendar}
              title="Tagihan rutin"
              subtitle={upcomingBills.length > 0 ? `±${formatRp(Math.round(monthlyBillsTotal))} per bulan` : "Langganan & cicilan aktif"}
              help="Langganan aktif dan cicilan yang belum lunas, diurutkan dari jatuh tempo terdekat. Tagihan tahunan dihitung ÷ 12 untuk estimasi per bulan."
              action={<DetailButton onClick={() => onSwitchTab("subscription")}>Detail</DetailButton>}
            />
            {upcomingBills.length === 0 ? (
              <Empty>Tidak ada tagihan aktif.</Empty>
            ) : (
              <motion.ul variants={stagger(0.08)} {...inView} className="space-y-2">
                {upcomingBills.slice(0, 4).map((bill) => {
                  const overdue = bill.daysLeft < 0;
                  const urgent = bill.daysLeft <= 3;
                  const soon = bill.daysLeft <= 7;
                  return (
                    <motion.li
                      key={bill.id}
                      variants={slideIn}
                      whileHover={{ x: 3 }}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 ${
                        urgent ? "border-rose-200 bg-rose-50/40" : soon ? "border-amber-200 bg-amber-50/40" : "border-slate-100"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex size-11 shrink-0 flex-col items-center justify-center rounded-xl leading-none ${
                            urgent ? "bg-rose-100 text-rose-700" : soon ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          <span className="text-sm font-semibold">{bill.next?.getDate()}</span>
                          <span className="mt-0.5 text-[9px] font-medium uppercase">
                            {bill.next?.toLocaleString("id-ID", { month: "short" })}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">{bill.name}</p>
                          <p className={`mt-0.5 text-[11px] ${urgent ? "text-rose-600" : soon ? "text-amber-700" : "text-slate-400"}`}>
                            {overdue ? `Lewat ${Math.abs(bill.daysLeft)} hari` : formatDueLabel(bill.daysLeft)} · {bill.kind}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {soon && <Ping className={urgent ? "bg-rose-400" : "bg-amber-400"} dot={urgent ? "bg-rose-500" : "bg-amber-500"} />}
                        <span className="text-sm font-semibold tabular-nums text-slate-900">{formatRp(Number(bill.amount))}</span>
                      </div>
                    </motion.li>
                  );
                })}
                {upcomingBills.length > 4 && (
                  <p className="pt-1 text-right text-[11px] text-slate-400">+{upcomingBills.length - 4} tagihan lainnya</p>
                )}
              </motion.ul>
            )}
          </motion.section>
        </div>

        {/* Cicilan & KPR: hutang jangka panjang, terpisah dari kekayaan bersih */}
        {installments.length > 0 && (
          <motion.section variants={rise} {...inView} className={`${panel} group/section p-5 sm:p-6`}>
            <SectionTitle
              icon={Landmark}
              title="Cicilan & KPR"
              subtitle="Hutang jangka panjang, dipisah dari kekayaan bersih dan hutang kartu"
              help="Sisa hutang = cicilan per bulan × sisa kali bayar (termasuk bunga di cicilan). Tidak dikurangkan dari kekayaan bersih karena rumah/kendaraannya juga tidak dihitung sebagai aset."
              action={<DetailButton onClick={() => onSwitchTab("installment")}>Cicilan</DetailButton>}
            />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Sisa hutang</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                  <CountUp value={bankStats.installmentDebt} format={formatRp} />
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Cicilan per bulan</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatRp(bankStats.installmentMonthly)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Aktif</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{bankStats.installmentCount} cicilan</p>
              </div>
            </div>
            <motion.ul variants={stagger(0.06)} {...inView} className="mt-5 space-y-4">
              {installments.map((inst, i) => {
                const c = computeInstallment(inst);
                return (
                  <motion.li key={inst.id} variants={rise}>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="min-w-0 truncate">
                        <span className="font-semibold text-slate-800">{inst.name}</span>
                        <span className="text-slate-400">
                          {inst.lender ? ` · ${inst.lender}` : ""} · {c.paidCount}/{inst.tenor_months} kali ·{" "}
                          {c.isPaidOff ? "lunas" : `lunas ${c.endDate.toLocaleDateString("id-ID", { month: "short", year: "numeric" })}`}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        <span className="font-semibold text-slate-900">{formatRp(c.remainingDebt)}</span>
                        <span className="text-slate-400"> · {formatRp(c.monthly)}/bln</span>
                      </span>
                    </div>
                    <Bar value={barValue(c.progressPct)} color={c.isPaidOff ? accents.emerald : accents.sky} delay={0.1 + Math.min(i, 8) * 0.06} />
                  </motion.li>
                );
              })}
            </motion.ul>
          </motion.section>
        )}

        {/* ⑥ Footer hint */}
        <p className="flex items-center justify-center gap-2 pb-2 text-center text-[11px] text-slate-400">
          <Landmark className="size-3.5" />
          Ketuk ikon (i) untuk melihat cara hitung. Ikon mata di menu menyembunyikan semua nominal.
        </p>
      </div>
    </MotionConfig>
  );
}
