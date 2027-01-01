"use client";

import React, { useState, useMemo } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useAppState, useWalletScope } from "@/hooks/useAppState";
import { WalletSwitcher } from "./ui/WalletSwitcher";
import { computeBudgetUsage, formatMonthLabel, getBudgetStatus, BUDGET_STATUS_LABEL } from "@/lib/budgets";
import { daysUntil, formatDueLabel, getNextDueDate } from "@/lib/bills";
import { computeInstallment, summarizeInstallments } from "@/lib/installments";
import { allocatedForMonth, monthSurplus } from "@/lib/pockets";
import { CategoryIcon } from "./ui/categoryVisuals";
import { isReimburseTransaction } from "@/lib/categories";
import { computeReimburseCoverage } from "@/lib/reimburse";
import { summarizeWallets } from "@/lib/walletSummary";
import { investmentMarketValue } from "@/lib/investments";
import { WalletBreakdown } from "./dashboard/WalletBreakdown";
import { SpendingBreakdown } from "./dashboard/SpendingBreakdown";
import { AiInsights } from "./ai/AiInsights";
import {
  accents,
  Bar,
  clampPct,
  CountUp,
  DetailButton,
  Empty,
  Help,
  inView,
  MetricCard,
  panel,
  Ping,
  Ring,
  rise,
  SectionTitle,
  slideIn,
  stagger,
  StatList,
  StatRow,
  tones,
  type Tone,
} from "./dashboard/motionKit";
import { AlertTriangle, ArrowDown, ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, Info, RefreshCw } from "lucide-react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];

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
    investments: allInvestments,
  } = useAppState();
  // Data mengikuti dompet yang dipilih (Semua / Pribadi / Kontrakan / ...)
  const { banks, transactions, deposits, cryptos, investments, ecommerce, subscriptions, installments } = useWalletScope();

  const [selectedMonth, setSelectedMonth] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"));
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [checkedAt, setCheckedAt] = useState(() => new Date());

  const periodString = `${selectedYear}-${selectedMonth}`;
  const monthLabel = new Date(parseInt(selectedYear), parseInt(selectedMonth) - 1).toLocaleString("id-ID", {
    month: "long",
    year: "numeric",
  });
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
            investmentValue: investmentMarketValue(allInvestments),
            month: periodString,
          })
        : [],
    [walletFilter, wallets, allBanks, allTransactions, allDeposits, allCryptos, allInvestments, periodString]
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
    // Saham & kripto: nilai pasar dari menu Portofolio (+ data kripto versi lama bila masih ada)
    const activeCryptos = cryptos.reduce((sum, c) => sum + (Number(c.value_idr) || 0), 0) + investmentMarketValue(investments);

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
  }, [banks, deposits, cryptos, investments, installments]);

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
    danger: { icon: AlertTriangle, cls: "text-danger", label: "Perlu tindakan" },
    warning: { icon: AlertTriangle, cls: "text-warning", label: "Perhatikan" },
    info: { icon: Info, cls: "text-info", label: "Info" },
    success: { icon: CheckCircle2, cls: "text-success", label: "Baik" },
  } as const;

  // Bulan sebelumnya / berikutnya (stepper periode)
  const shiftMonth = (delta: number) => {
    const d = new Date(parseInt(selectedYear, 10), parseInt(selectedMonth, 10) - 1 + delta, 1);
    setSelectedYear(String(d.getFullYear()));
    setSelectedMonth(String(d.getMonth() + 1).padStart(2, "0"));
  };
  const statusTone = (tone: Tone) => tones[tone];
  const dash = "–";

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* ① Kepala halaman: satu h1, periode, dompet, dan satu aksi */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-heading text-3xl font-medium leading-[var(--leading-display)] tracking-[var(--tracking-display)] text-fg">
              Ringkasan <span className="capitalize">{monthLabel}</span>
            </h1>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={syncing ? "sync" : checkedAt.getTime()}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="mt-1 text-sm text-fg-secondary"
                role="status"
              >
                {walletFilter !== "all" ? `Dompet ${walletFilter} · ` : ""}
                {syncing
                  ? "Menyinkronkan data..."
                  : `Diperbarui ${checkedAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`}
              </motion.p>
            </AnimatePresence>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <WalletSwitcher />
            <div className="inline-flex items-center rounded-xl border border-line bg-surface" role="group" aria-label="Periode">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Bulan sebelumnya"
                className="flex size-9 items-center justify-center rounded-xl text-fg-secondary transition-colors hover:bg-surface-muted hover:text-fg"
              >
                <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <span className="min-w-24 px-1 text-center text-sm font-medium tabular-nums text-fg">
                {MONTHS[parseInt(selectedMonth, 10) - 1]} {selectedYear}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Bulan berikutnya"
                className="flex size-9 items-center justify-center rounded-xl text-fg-secondary transition-colors hover:bg-surface-muted hover:text-fg"
              >
                <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={handleRefresh}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-sm font-medium text-fg transition-colors hover:bg-surface-muted disabled:opacity-60"
            >
              <RefreshCw className={`size-4 ${syncing ? "animate-spin motion-reduce:animate-none" : ""}`} strokeWidth={1.75} aria-hidden="true" />
              Perbarui data
            </button>
          </div>
        </header>

        {/* ② Kekayaan bersih */}
        <motion.section variants={stagger()} initial="hidden" animate="show" className={`${panel} p-5 sm:p-6`}>
          <motion.div variants={rise} className="flex items-center gap-1 text-sm text-fg-secondary">
            Kekayaan bersih
            <Help label="Kekayaan bersih">
              Saldo rekening & e-wallet + deposito aktif + kripto, dikurangi saldo minus paylater/kartu kredit. Sisa cicilan (KPR,
              kendaraan, dll) ditampilkan terpisah di panel Cicilan & KPR karena rumah/kendaraannya juga tidak dihitung sebagai
              aset. Tidak terpengaruh pilihan bulan.
            </Help>
          </motion.div>
          <motion.p
            variants={rise}
            className="mt-1 truncate font-heading text-4xl font-medium leading-[var(--leading-display)] tracking-[var(--tracking-display)] text-fg tabular-nums sm:text-5xl"
          >
            <CountUp value={bankStats.netWorth} format={formatRp} />
          </motion.p>
          <motion.dl variants={rise} className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line-subtle pt-4 sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <dt className="text-xs text-fg-muted">Aset</dt>
              <dd className="mt-0.5 text-sm font-medium tabular-nums text-fg">{formatRp(bankStats.totalAssets)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">Hutang kartu</dt>
              <dd className="mt-0.5 text-sm font-medium tabular-nums text-fg">{formatRp(bankStats.totalDebt)}</dd>
            </div>
            {bankStats.installmentDebt > 0 && (
              <div>
                <dt className="text-xs text-fg-muted">Sisa cicilan</dt>
                <dd className="mt-0.5 text-sm font-medium tabular-nums text-fg">{formatRp(bankStats.installmentDebt)}</dd>
              </div>
            )}
            <div>
              <dt className="flex items-center gap-1 text-xs text-fg-muted">
                Arus kas bulan ini
                <Help label="Arus kas">
                  Pemasukan + reimburse kantor − pengeluaran di bulan terpilih. Transfer antar rekening sendiri tidak dihitung.
                </Help>
              </dt>
              <dd className={`mt-0.5 text-sm font-medium tabular-nums ${stats.cashflow >= 0 ? "text-success" : "text-danger"}`}>
                <CountUp value={stats.cashflow} format={signedRp} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">Rasio menabung</dt>
              <dd className="mt-0.5 text-sm font-medium tabular-nums text-fg">{stats.income > 0 ? pct(stats.savingRate) : dash}</dd>
            </div>
          </motion.dl>
          <motion.div variants={rise} className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-fg-secondary">
            <span>{banks.length} akun tercatat</span>
            {attentionCount > 0 ? (
              <button
                type="button"
                onClick={() => document.getElementById("perlu-perhatian")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="inline-flex min-h-9 items-center gap-2 rounded-xl px-2 font-medium text-fg transition-colors hover:bg-surface-muted"
              >
                <Ping />
                Tinjau {attentionCount} catatan
                <ArrowDown className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 text-success">
                <CheckCircle2 className="size-4" strokeWidth={1.75} aria-hidden="true" /> Semua aman bulan ini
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

        {/* ③ KPI */}
        <motion.div variants={stagger()} initial="hidden" animate="show" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            tone="blue"
            label="Pemasukan"
            hue="var(--tone-green)"
            value={<CountUp value={stats.income} format={formatRp} />}
            description={stats.reimburse > 0 ? "Gaji & pemasukan lain, di luar reimburse." : "Gaji & pemasukan lain bulan ini."}
            help="Total transaksi bertipe pemasukan di bulan terpilih. Tidak termasuk Transfer Masuk dan kategori Reimburse Kantor (dipisah karena itu penggantian biaya, bukan penghasilan). Rasio menabung dihitung dari angka ini."
            onOpen={() => onSwitchTab("report")}
            openLabel="Buka laporan"
            progress={barValue(clampPct(stats.savingRate))}
            progressLabel="Disisihkan dari pemasukan"
            progressText={stats.income > 0 ? pct(stats.savingRate) : dash}
            footer={
              <>
                {stats.reimburse > 0 && (
                  <span>
                    Reimburse kantor <span className="font-medium text-fg-secondary">+{formatRp(stats.reimburse)}</span>
                  </span>
                )}
                <span>
                  Arus kas{" "}
                  <span className={`font-medium ${stats.cashflow >= 0 ? "text-success" : "text-danger"}`}>{signedRp(stats.cashflow)}</span>
                </span>
              </>
            }
          />
          <MetricCard
            tone={expenseOfIncome >= 100 ? "rose" : "blue"}
            label="Pengeluaran"
            hue="var(--tone-sky)"
            value={<CountUp value={stats.expense} format={formatRp} />}
            description="Belanja bulan ini di luar transfer."
            help="Total transaksi bertipe pengeluaran di bulan terpilih, tanpa Transfer Keluar. Bar menunjukkan porsinya terhadap pemasukan."
            onOpen={() => onSwitchTab("report")}
            openLabel="Buka laporan"
            progress={barValue(clampPct(expenseOfIncome))}
            progressLabel="Dari pemasukan"
            progressText={stats.income > 0 ? pct(expenseOfIncome) : dash}
            footer={
              <>
                <span>
                  Hemat diskon <span className="font-medium text-fg-secondary">{formatRp(stats.savingsDiscount)}</span>
                </span>
                <span>
                  E-commerce <span className="font-medium text-fg-secondary">{formatRp(ecomMonthlyTotal)}</span>
                </span>
              </>
            }
          />
          <MetricCard
            tone={budgetUsagePercentage >= 90 || sisaBudget < 0 ? "rose" : budgetUsagePercentage >= 75 ? "amber" : "blue"}
            label="Sisa budget"
            hue="var(--tone-amber)"
            value={<CountUp value={sisaBudget} format={signedRp} />}
            description={!hasBudget ? "Belum ada budget, jadi angka ini sama dengan arus kas." : sisaBudget < 0 ? "Over budget bulan ini." : "Sisa anggaran bulan ini."}
            help="Total limit budget bulan ini dikurangi pengeluaran yang masuk kategori ber-budget. Bila belum ada budget, yang tampil adalah arus kas."
            onOpen={() => onSwitchTab("budget")}
            openLabel={hasBudget ? "Buka budget" : "Atur budget"}
            progress={hasBudget ? barValue(clampPct(budgetUsagePercentage)) : undefined}
            progressLabel={hasBudget ? "Budget terpakai" : undefined}
            progressText={hasBudget ? pct(budgetUsagePercentage) : undefined}
            footer={
              !hasBudget ? undefined : dailyAllowance === null ? (
                <span>Periode sudah selesai</span>
              ) : (
                <span>
                  Jatah harian <span className="font-medium text-fg-secondary">{formatRp(dailyAllowance)}</span> · {daysLeftInPeriod} hari lagi
                </span>
              )
            }
          />
          <MetricCard
            tone={health.dti > 40 ? "rose" : "blue"}
            label="Hutang kartu & paylater"
            hue="var(--tone-rose)"
            value={<CountUp value={bankStats.totalDebt} format={formatRp} />}
            description="Saldo minus kartu kredit & paylater. Cicilan dan KPR ada di panelnya sendiri."
            help="Total saldo minus rekening bertipe kartu kredit & paylater. Sisa cicilan (KPR dll) tidak dihitung di sini. Bar = (saldo paylater/CC + cicilan per bulan) ÷ pemasukan bulan ini, jadi beban cicilan bulanan tetap terlihat."
            onOpen={() => onSwitchTab("bank")}
            openLabel="Buka rekening"
            progress={barValue(clampPct(health.dti))}
            progressLabel="Beban hutang dari pemasukan"
            progressText={pct(health.dti)}
            footer={
              <span>
                Cicilan <span className="font-medium text-fg-secondary">{formatRp(bankStats.installmentMonthly)}</span> per bulan
              </span>
            }
          />
        </motion.div>

        {/* Reimburse kantor: limit bulanan vs biaya kerja */}
        {reimburseCover && (reimburseCover.limit > 0 || reimburseCover.cost > 0) && (
          <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <h2 className="text-base font-medium text-fg">Reimburse kantor</h2>
                  <Help label="Reimburse kantor">
                    Biaya kerja = pengeluaran yang dicentang &quot;Ditanggung reimburse kantor&quot;. Dihitung urut tanggal: selama limit
                    bulan ini masih ada, ditanggung kantor; setelah limit habis, sisanya jadi tanggungan pribadi. Limit diatur di menu
                    Import Gojek; bila belum diatur, limit = reimburse yang sudah diterima bulan ini.
                  </Help>
                </div>
                <p className="mt-0.5 text-sm text-fg-secondary">
                  Limit <span className="font-medium tabular-nums text-fg">{formatRp(reimburseCover.limit)}</span>
                  {reimburseCover.limitSource === "received" ? " (reimburse diterima)" : ""} · Biaya kerja{" "}
                  <span className="font-medium tabular-nums text-fg">{formatRp(reimburseCover.cost)}</span>
                  <span className="text-fg-muted"> ({reimburseCover.count} transaksi)</span>
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusTone(reimburseCover.personal > 0 ? "amber" : "emerald")}`}>
                {reimburseCover.personal > 0
                  ? `Lewat limit ${formatRp(reimburseCover.personal)}, tanggungan lo`
                  : `Sisa limit ${formatRp(reimburseCover.remaining)}`}
              </span>
            </div>
            <Bar
              className="mt-4 h-1.5"
              value={barValue(reimburseCover.limit > 0 ? (reimburseCover.covered / reimburseCover.limit) * 100 : 100)}
              color={reimburseCover.personal > 0 ? accents.amber : accents.blue}
              delay={0.1}
            />
            <p className="mt-2 text-xs text-fg-muted">
              Ditanggung kantor {formatRp(reimburseCover.covered)}
              {reimburseCover.limit > 0 ? ` (${pct((reimburseCover.covered / reimburseCover.limit) * 100)} dari limit)` : ""} · Reimburse
              diterima {formatRp(reimburseCover.received)}
            </p>
          </motion.section>
        )}

        <AiInsights period={periodString} monthLabel={monthLabel} />

        {/* ④ Komposisi + perlu perhatian */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SpendingBreakdown
            transactions={transactions}
            period={periodString}
            monthLabel={monthLabel}
            formatRp={formatRp}
            hideNumbers={hideNumbers}
            onSwitchTab={onSwitchTab}
            className="lg:col-span-2"
          />

          <motion.section id="perlu-perhatian" variants={rise} {...inView} className={`${panel} scroll-mt-24 p-5 sm:p-6`}>
            <SectionTitle
              title="Perlu perhatian"
              subtitle={`${insights.length} catatan otomatis dari data lo`}
              help="Dibuat otomatis dari budget yang over/hampir habis, tagihan dalam 7 hari, pengeluaran tanpa budget, sisa belum dialokasikan ke pos, dan rasio menabung."
            />
            <motion.ul variants={stagger()} {...inView} className="-mx-2 divide-y divide-line-subtle">
              {insights.map((ins, i) => {
                const s = insightStyle[ins.tone];
                const content = (
                  <>
                    <s.icon className={`mt-0.5 size-4 shrink-0 ${s.cls}`} strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1 text-sm text-fg">
                      <span className="sr-only">{s.label}: </span>
                      {ins.text}
                    </span>
                    {ins.tab && <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />}
                  </>
                );
                return (
                  <motion.li key={i} variants={slideIn}>
                    {ins.tab ? (
                      <button
                        type="button"
                        onClick={() => onSwitchTab(ins.tab!)}
                        className="flex w-full items-start gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-surface-muted"
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="flex items-start gap-3 px-2 py-3">{content}</div>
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
          <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
            <SectionTitle
              title="Kesehatan keuangan"
              help="Skor mulai dari 50, ditambah rasio menabung (maks. +30), dikurangi beban hutang bulanan ÷ pemasukan × 50 (maks. −25). Rentang 10 sampai 100."
            />
            <div className="flex items-center gap-5">
              <Ring value={hideNumbers ? 0 : health.score} color={accents[health.tone]}>
                <span className="text-2xl font-medium tabular-nums text-fg">
                  <CountUp value={health.score} format={(v) => (hideNumbers ? "••" : String(v))} />
                </span>
                <span className="text-xs text-fg-muted">skor</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone(health.tone)}`}>{health.badge}</span>
                <p className="mt-2 text-sm text-fg-secondary">{health.tip}</p>
              </div>
            </div>
            <div className="mt-4">
              <StatList>
                <StatRow label="Rasio hutang bulanan" value={pct(health.dti)} tone={health.dti > 40 ? "text-danger" : "text-fg"} />
                <StatRow
                  label="Rasio menabung"
                  value={`${pct(stats.savingRate)} · ${stats.savingRate >= 20 ? "ideal" : "di bawah 20%"}`}
                  tone={stats.savingRate >= 20 ? "text-success" : "text-danger"}
                />
              </StatList>
            </div>
          </motion.section>

          {/* Ramalan arus kas */}
          <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
            <SectionTitle
              title="Ramalan arus kas"
              subtitle={forecast.projected ? "Proyeksi sampai akhir bulan" : "Hasil akhir periode"}
              help="Untuk bulan berjalan: pemasukan + reimburse kantor − (rata-rata pengeluaran harian sejauh ini × jumlah hari dalam bulan). Untuk bulan lain: arus kas aktual."
            />
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-2xl font-medium tracking-tight tabular-nums text-fg">
                <CountUp value={forecast.val} format={formatRp} />
              </p>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone(forecast.val >= 0 ? "emerald" : "rose")}`}>
                {forecast.val >= 0 ? "Surplus" : "Defisit"}
              </span>
            </div>
            <p className="mt-2 text-sm text-fg-secondary">{forecast.desc}</p>
            <div className="mt-5">
              <div className="mb-1.5 flex justify-between text-xs text-fg-muted">
                <span>Sisa dari pemasukan</span>
                <span className="font-medium tabular-nums text-fg-secondary">
                  {stats.income <= 0 ? dash : forecast.pct < -100 ? "minus > 100%" : pct(forecast.pct)}
                </span>
              </div>
              <Bar value={barValue(clampPct(forecast.pct))} color={forecast.val >= 0 ? accents.blue : accents.rose} delay={0.1} />
            </div>
          </motion.section>

          {/* Penggunaan budget */}
          <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6 md:col-span-2 xl:col-span-1`}>
            <SectionTitle
              title="Penggunaan budget"
              subtitle={<span className="capitalize">{formatMonthLabel(periodString)}</span>}
              help="Pengeluaran di kategori yang punya budget dibanding total limitnya. Daftar di bawah = kategori dengan persentase terpakai tertinggi."
              action={<DetailButton onClick={() => onSwitchTab("budget")}>{hasBudget ? "Buka budget" : "Atur budget"}</DetailButton>}
            />
            {!hasBudget ? (
              <Empty>Belum ada budget bulan ini. Pasang limit per kategori supaya pengeluaran bisa dipantau di sini.</Empty>
            ) : (
              <>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-lg font-medium tabular-nums text-fg">
                    <CountUp value={budgetUsage.totalSpent} format={formatRp} />
                    <span className="text-sm font-normal text-fg-muted"> / {formatRp(budgetUsage.totalLimit)}</span>
                  </p>
                  <span className={`text-sm font-medium tabular-nums ${budgetUsagePercentage >= 90 ? "text-danger" : "text-fg"}`}>
                    {pct(budgetUsagePercentage)}
                  </span>
                </div>
                <Bar
                  className="mt-2 h-1.5"
                  value={barValue(budgetUsagePercentage)}
                  color={budgetUsagePercentage >= 90 ? accents.rose : budgetUsagePercentage >= 75 ? accents.amber : accents.blue}
                />
                <motion.ul variants={stagger()} {...inView} className="mt-5 space-y-4">
                  {criticalBudgets.map((g, i) => {
                    const used = g.limit > 0 ? (g.spent / g.limit) * 100 : 0;
                    const status = getBudgetStatus(g.spent, g.limit);
                    const tone: Tone = status === "over" ? "rose" : status === "warning" ? "amber" : "emerald";
                    return (
                      <motion.li key={g.rootId} variants={rise}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2 text-sm text-fg">
                            <CategoryIcon name={g.rootName} className="size-4 shrink-0 text-fg-muted" />
                            <span className="truncate">{g.rootName}</span>
                          </span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${statusTone(tone)}`}>
                            {pct(used)} · {BUDGET_STATUS_LABEL[status]}
                          </span>
                        </div>
                        <Bar className="mt-1.5 h-1.5" value={barValue(used)} color={tone === "emerald" ? accents.blue : accents[tone]} delay={0.05 + i * 0.035} />
                      </motion.li>
                    );
                  })}
                </motion.ul>
              </>
            )}
          </motion.section>
        </div>

        {/* ⑥ Aset & tagihan */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
            <SectionTitle
              title="Aset & kekayaan"
              subtitle="Posisi saat ini, tidak tergantung bulan"
              action={<DetailButton onClick={() => onSwitchTab("portfolio")}>Buka portofolio</DetailButton>}
            />
            <StatList>
              <StatRow label={`Saldo rekening & e-wallet (${banks.length} akun)`} value={formatRp(bankStats.cash)} />
              <StatRow label="Deposito aktif" value={formatRp(bankStats.activeDeposits)} />
              <StatRow label="Saham & kripto" value={formatRp(bankStats.activeCryptos)} />
              <StatRow
                label="Paylater & kartu kredit"
                value={bankStats.cardDebt > 0 ? `−${formatRp(bankStats.cardDebt)}` : formatRp(0)}
                tone={bankStats.cardDebt > 0 ? "text-danger" : "text-fg"}
              />
              <StatRow
                strong
                label="Kekayaan bersih"
                value={<CountUp value={bankStats.netWorth} format={formatRp} />}
                tone={bankStats.netWorth >= 0 ? "text-fg" : "text-danger"}
              />
            </StatList>
          </motion.section>

          <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
            <SectionTitle
              title="Tagihan rutin"
              subtitle={upcomingBills.length > 0 ? `Sekitar ${formatRp(Math.round(monthlyBillsTotal))} per bulan` : "Langganan & cicilan aktif"}
              help="Langganan aktif dan cicilan yang belum lunas, diurutkan dari jatuh tempo terdekat. Tagihan tahunan dihitung ÷ 12 untuk estimasi per bulan."
              action={<DetailButton onClick={() => onSwitchTab("subscription")}>Buka tagihan</DetailButton>}
            />
            {upcomingBills.length === 0 ? (
              <Empty>Tidak ada tagihan aktif.</Empty>
            ) : (
              <motion.ul variants={stagger()} {...inView} className="divide-y divide-line-subtle">
                {upcomingBills.slice(0, 4).map((bill) => {
                  const overdue = bill.daysLeft < 0;
                  const urgent = bill.daysLeft <= 3;
                  const soon = bill.daysLeft <= 7;
                  return (
                    <motion.li key={bill.id} variants={slideIn} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border border-line leading-none text-fg">
                          <span className="text-sm font-medium tabular-nums">{bill.next?.getDate()}</span>
                          <span className="mt-0.5 text-[11px] text-fg-muted">{bill.next?.toLocaleString("id-ID", { month: "short" })}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-fg">{bill.name}</p>
                          <p className={`mt-0.5 flex items-center gap-1.5 text-xs ${urgent ? "text-danger" : soon ? "text-warning" : "text-fg-muted"}`}>
                            {soon && <Ping className={urgent ? "bg-danger" : "bg-warning"} />}
                            {overdue ? `Lewat ${Math.abs(bill.daysLeft)} hari` : formatDueLabel(bill.daysLeft)} · {bill.kind}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-medium tabular-nums text-fg">{formatRp(Number(bill.amount))}</span>
                    </motion.li>
                  );
                })}
                {upcomingBills.length > 4 && (
                  <p className="pt-2.5 text-right text-xs text-fg-muted">+{upcomingBills.length - 4} tagihan lainnya</p>
                )}
              </motion.ul>
            )}
          </motion.section>
        </div>

        {/* Cicilan & KPR: hutang jangka panjang, terpisah dari kekayaan bersih */}
        {installments.length > 0 && (
          <motion.section variants={rise} {...inView} className={`${panel} p-5 sm:p-6`}>
            <SectionTitle
              title="Cicilan & KPR"
              subtitle="Hutang jangka panjang, dipisah dari kekayaan bersih dan hutang kartu"
              help="Sisa hutang = cicilan per bulan × sisa kali bayar (termasuk bunga di cicilan). Tidak dikurangkan dari kekayaan bersih karena rumah/kendaraannya juga tidak dihitung sebagai aset."
              action={<DetailButton onClick={() => onSwitchTab("installment")}>Buka cicilan</DetailButton>}
            />
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-fg-muted">Sisa hutang</dt>
                <dd className="mt-0.5 text-lg font-medium tabular-nums text-fg">
                  <CountUp value={bankStats.installmentDebt} format={formatRp} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">Cicilan per bulan</dt>
                <dd className="mt-0.5 text-lg font-medium tabular-nums text-fg">{formatRp(bankStats.installmentMonthly)}</dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">Aktif</dt>
                <dd className="mt-0.5 text-lg font-medium tabular-nums text-fg">{bankStats.installmentCount} cicilan</dd>
              </div>
            </dl>
            <motion.ul variants={stagger()} {...inView} className="mt-5 space-y-4">
              {installments.map((inst, i) => {
                const c = computeInstallment(inst);
                return (
                  <motion.li key={inst.id} variants={rise}>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                      <span className="min-w-0 truncate">
                        <span className="font-medium text-fg">{inst.name}</span>
                        <span className="text-fg-muted">
                          {inst.lender ? ` · ${inst.lender}` : ""} · {c.paidCount}/{inst.tenor_months} kali ·{" "}
                          {c.isPaidOff ? "lunas" : `lunas ${c.endDate.toLocaleDateString("id-ID", { month: "short", year: "numeric" })}`}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        <span className="font-medium text-fg">{formatRp(c.remainingDebt)}</span>
                        <span className="text-fg-muted"> · {formatRp(c.monthly)} per bulan</span>
                      </span>
                    </div>
                    <Bar value={barValue(c.progressPct)} color={c.isPaidOff ? accents.emerald : accents.blue} delay={0.05 + Math.min(i, 8) * 0.035} />
                  </motion.li>
                );
              })}
            </motion.ul>
          </motion.section>
        )}

        <p className="pb-2 text-center text-xs text-fg-muted">
          Ketuk ikon (i) untuk melihat cara hitung. Ikon mata di menu menyembunyikan semua nominal.
        </p>
      </div>
    </MotionConfig>
  );
}
