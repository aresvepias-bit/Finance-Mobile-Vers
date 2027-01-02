// Notifikasi lonceng: dihitung dari data yang sudah dimuat (tanpa tabel baru).
// - Ringkasan pengeluaran kemarin
// - Tagihan langganan & cicilan yang jatuh tempo <= 3 hari, atau cicilan yang terlewat
// - Budget kategori bulan ini yang waspada / lewat
// - Saldo rekening (bukan kartu kredit / paylater) yang minus
// - Biaya kerja yang lewat limit reimburse bulan ini
// - Beli rutin (DCA) yang jatuh tempo, dan alert harga saham/kripto yang terpenuhi
// - Deposito yang jatuh tempo dalam 7 hari atau sudah lewat tapi belum dicairkan/diperpanjang
// Setiap notifikasi punya id stabil, jadi status "sudah dibaca" bisa diingat per perangkat.

import { daysUntil, formatDueLabel, getNextDueDate } from "./bills";
import { computeBudgetUsage, getBudgetStatus, type BudgetRecord } from "./budgets";
import { isReimburseTransaction, SYSTEM_CATEGORY_NAMES, type CategoryRecord } from "./categories";
import { computeInstallment, type InstallmentRecord } from "./installments";
import { computeReimburseCoverage } from "./reimburse";
import {
  buildHolding,
  checkAlert,
  daysToDue,
  formatUnitPrice,
  type InvestmentAssetRecord,
  type InvestmentPlanRecord,
} from "./investments";
import { ARO_LABEL, DEPOSIT_REMIND_DAYS, viewDeposit, type DepositRecord } from "./deposits";

export type NotifTone = "info" | "success" | "warning" | "danger";
export type NotifKind = "daily" | "due" | "overdue" | "budget" | "balance" | "reimburse" | "dca" | "price" | "deposit";

export interface AppNotification {
  id: string;
  kind: NotifKind;
  tone: NotifTone;
  title: string;
  body: string;
  /** Tab tujuan saat notifikasi diklik */
  tab: string;
  /** Urutan tampil: kecil = di atas */
  priority: number;
}

interface TxLike {
  id: string;
  type: string;
  date?: string;
  amount: number | string;
  reimbursable?: boolean;
  categoryName?: string | null;
  category?: string | null;
  categoryId?: string | null;
  subCategoryId?: string | null;
}

interface SubscriptionLike {
  id: string;
  name: string;
  amount: number | string;
  billing_cycle: string;
  due_date: string;
  bank_name?: string;
  status: string;
}

interface BankLike {
  id: string;
  name: string;
  account_type?: string;
  currentBalance?: number | string;
}

export interface NotificationInput {
  transactions: TxLike[];
  subscriptions: SubscriptionLike[];
  installments: InstallmentRecord[];
  banks: BankLike[];
  budgets: BudgetRecord[];
  categories: CategoryRecord[];
  reimburseLimit?: number;
  investments?: InvestmentAssetRecord[];
  investmentPlans?: InvestmentPlanRecord[];
  deposits?: DepositRecord[];
  fmt: (amount: number) => string;
  today?: Date;
}

const DUE_WINDOW_DAYS = 3;
const AVG_WINDOW_DAYS = 30;

/** Tanggal lokal YYYY-MM-DD */
export function toYmd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function isSpending(t: TxLike) {
  if (t.type !== "expense") return false;
  const name = t.categoryName || t.category || "";
  return !SYSTEM_CATEGORY_NAMES.includes(name) && !isReimburseTransaction(t);
}

function dailySummary(input: NotificationInput, today: Date): AppNotification {
  const { transactions, fmt } = input;
  const yesterday = toYmd(addDays(today, -1));
  const windowStart = toYmd(addDays(today, -1 - AVG_WINDOW_DAYS));
  const yLabel = addDays(today, -1).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" });

  let total = 0;
  let count = 0;
  let office = 0;
  let windowTotal = 0;
  let hasHistory = false;
  const byCat: Record<string, number> = {};

  for (const t of transactions) {
    if (!t.date || !isSpending(t)) continue;
    const amt = Number(t.amount) || 0;
    if (t.date === yesterday) {
      total += amt;
      count++;
      if (t.reimbursable) office += amt;
      const cat = t.categoryName || t.category || "Lainnya";
      byCat[cat] = (byCat[cat] || 0) + amt;
    } else if (t.date >= windowStart && t.date < yesterday) {
      windowTotal += amt;
      hasHistory = true;
    }
  }

  const base = { id: `daily:${yesterday}`, kind: "daily" as const, tab: "input", priority: 1 };
  if (count === 0) {
    return {
      ...base,
      tone: "info",
      title: "Kemarin belum ada pengeluaran tercatat",
      body: `${yLabel}: kalau ada belanja yang belum dicatat, catat sekarang biar laporan tetap akurat.`,
    };
  }

  const [topCat, topAmt] = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  const parts = [`${count} transaksi`, `terbesar ${topCat} ${fmt(topAmt)}`];
  if (office > 0) parts.push(`${fmt(office)} dicentang kantor`);

  let tone: NotifTone = "info";
  const avg = windowTotal / AVG_WINDOW_DAYS;
  if (hasHistory && avg > 0) {
    const diff = Math.round(((total - avg) / avg) * 100);
    if (diff >= 30) {
      tone = "warning";
      parts.push(`${diff}% di atas rata-rata harian ${fmt(Math.round(avg))}`);
    } else if (diff <= -30) {
      tone = "success";
      parts.push(`lebih hemat dari rata-rata harian ${fmt(Math.round(avg))}`);
    } else {
      parts.push(`rata-rata harian ${fmt(Math.round(avg))}`);
    }
  }

  return { ...base, tone, title: `Kemarin keluar ${fmt(total)}`, body: `${yLabel} · ${parts.join(" · ")}` };
}

function dueReminders(input: NotificationInput, today: Date): AppNotification[] {
  const { subscriptions, installments, fmt } = input;
  const out: AppNotification[] = [];

  for (const s of subscriptions) {
    if (s.status !== "active" || !s.due_date) continue;
    const next = getNextDueDate(s.due_date, s.billing_cycle, today);
    if (!next) continue;
    const days = daysUntil(next, today);
    if (days < 0 || days > DUE_WINDOW_DAYS) continue;
    out.push({
      id: `due:sub:${s.id}:${toYmd(next)}`,
      kind: "due",
      tone: days <= 1 ? "warning" : "info",
      title: `${s.name} jatuh tempo ${formatDueLabel(days).toLowerCase()}`,
      body: `${fmt(Number(s.amount) || 0)}${s.bank_name ? ` dari ${s.bank_name}` : ""} · tagihan langganan`,
      tab: "subscription",
      priority: 2 + days / 10,
    });
  }

  for (const inst of installments) {
    const c = computeInstallment(inst, today);
    if (c.isPaidOff || !c.nextDueDate || c.nextPeriod == null) continue;
    const auto = !!inst.auto_debit_from;
    if (c.overdueCount > 0) {
      out.push({
        id: `overdue:inst:${inst.id}:${c.nextPeriod}`,
        kind: "overdue",
        tone: "danger",
        title: `${inst.name}: ${c.overdueCount} cicilan terlewat`,
        body: `Cicilan ke-${c.nextPeriod} ${fmt(c.monthly)} belum tercatat dibayar. Tandai bayar di menu Cicilan.`,
        tab: "installment",
        priority: 0,
      });
      continue;
    }
    const days = c.daysUntilNext ?? 99;
    if (days < 0 || days > DUE_WINDOW_DAYS) continue;
    out.push({
      id: `due:inst:${inst.id}:${c.nextPeriod}`,
      kind: "due",
      tone: days <= 1 && !auto ? "warning" : "info",
      title: `${inst.name} jatuh tempo ${formatDueLabel(days).toLowerCase()}`,
      body: `Cicilan ke-${c.nextPeriod} ${fmt(c.monthly)}${inst.bank_name ? ` · ${inst.bank_name}` : ""}${auto ? " · didebet otomatis" : ""}`,
      tab: "installment",
      priority: 2 + days / 10,
    });
  }

  return out;
}

function budgetAlerts(input: NotificationInput, today: Date): AppNotification[] {
  const month = toYmd(today).slice(0, 7);
  const usage = computeBudgetUsage(input.budgets, input.transactions, input.categories, month);
  const out: AppNotification[] = [];
  for (const g of usage.groups) {
    for (const line of g.lines) {
      const status = getBudgetStatus(line.spent, line.limit);
      if (status === "safe") continue;
      const name = line.isRootLine ? g.rootName : `${g.rootName} › ${line.name}`;
      const pct = line.limit > 0 ? Math.round((line.spent / line.limit) * 100) : 100;
      out.push({
        id: `budget:${line.categoryId}:${month}:${status}`,
        kind: "budget",
        tone: status === "over" ? "danger" : "warning",
        title: status === "over" ? `Budget ${name} lewat batas` : `Budget ${name} sudah ${pct}%`,
        body: `Terpakai ${input.fmt(line.spent)} dari ${input.fmt(line.limit)} bulan ini.`,
        tab: "budget",
        priority: status === "over" ? 0.5 : 3,
      });
    }
  }
  return out;
}

function balanceAlerts(input: NotificationInput): AppNotification[] {
  return input.banks
    .filter((b) => b.account_type !== "credit_card" && b.account_type !== "paylater")
    .filter((b) => (Number(b.currentBalance) || 0) < 0)
    .map((b) => {
      const bal = Number(b.currentBalance) || 0;
      return {
        id: `balance:${b.id}:${Math.round(bal)}`,
        kind: "balance" as const,
        tone: "danger" as const,
        title: `Saldo ${b.name} minus`,
        body: `Saldo tercatat ${input.fmt(bal)}. Cek apakah ada pemasukan atau transfer yang belum dicatat.`,
        tab: "bank",
        priority: 0,
      };
    });
}

function reimburseAlert(input: NotificationInput, today: Date): AppNotification[] {
  const month = toYmd(today).slice(0, 7);
  const cover = computeReimburseCoverage(input.transactions, input.reimburseLimit).months[month];
  // Hanya bila limit diatur sendiri; tanpa limit, batasnya ikut reimburse yang masuk (sering belum masuk di awal bulan)
  if (!cover || cover.limitSource !== "setting" || cover.personal <= 0) return [];
  return [
    {
      id: `reimburse:${month}:${Math.round(cover.personal)}`,
      kind: "reimburse",
      tone: "warning",
      title: "Limit reimburse bulan ini habis",
      body: `Biaya kerja ${input.fmt(cover.cost)} dari limit ${input.fmt(cover.limit)}; ${input.fmt(cover.personal)} jadi tanggungan pribadi.`,
      tab: "dashboard",
      priority: 3,
    },
  ];
}

function dcaReminders(input: NotificationInput, today: Date): AppNotification[] {
  const assets = input.investments ?? [];
  const out: AppNotification[] = [];
  for (const p of input.investmentPlans ?? []) {
    if (!p.active) continue;
    const days = daysToDue(p.next_due, today);
    if (days > 1) continue;
    const asset = assets.find((a) => a.kind === p.kind && a.symbol === p.symbol);
    const price = asset ? (asset.price_source === "manual" ? asset.manual_price : asset.last_price) : null;
    const when = days < 0 ? `terlewat ${-days} hari` : days === 0 ? "hari ini" : "besok";
    out.push({
      id: `dca:${p.id}:${p.next_due}`,
      kind: "dca",
      tone: days < 0 ? "warning" : "info",
      title: `Beli rutin ${p.symbol} ${when}`,
      body: `Anggaran ${input.fmt(p.amount)}${p.bank_name ? ` dari ${p.bank_name}` : ""}${price ? ` · harga sekarang ${formatUnitPrice(price)}` : ""}. Buka Portofolio untuk catat dengan 1 klik.`,
      tab: "portfolio",
      priority: days <= 0 ? 1.5 : 2.5,
    });
  }
  return out;
}

function priceAlerts(input: NotificationInput, today: Date): AppNotification[] {
  const day = toYmd(today);
  const out: AppNotification[] = [];
  for (const a of input.investments ?? []) {
    const active = (a.alerts ?? []).filter((al) => al.active);
    if (!active.length) continue;
    let holding;
    try {
      holding = buildHolding(a);
    } catch {
      continue;
    }
    for (const al of active) {
      const check = checkAlert(al, holding, a.kind === "crypto" ? "dalam 24 jam" : "hari ini");
      if (!check.triggered) continue;
      out.push({
        // Sekali per hari per alert, supaya tidak berulang setiap harga berubah sedikit
        id: `price:${al.id}:${day}`,
        kind: "price",
        tone: check.tone === "success" ? "success" : "warning",
        title: check.headline,
        body: `${check.message}.${a.name ? ` ${a.name}.` : ""}`,
        tab: "portfolio",
        priority: 1.8,
      });
    }
  }
  return out;
}

function depositReminders(input: NotificationInput, today: Date): AppNotification[] {
  const out: AppNotification[] = [];
  for (const d of input.deposits ?? []) {
    if (d.status !== "active") continue;
    const v = viewDeposit(d, toYmd(today));
    if (v.daysLeft > DEPOSIT_REMIND_DAYS) continue;
    const when = v.daysLeft < 0 ? `lewat ${-v.daysLeft} hari` : v.daysLeft === 0 ? "hari ini" : v.daysLeft === 1 ? "besok" : `${v.daysLeft} hari lagi`;
    const next = d.aro === "none" ? "Catat pencairannya saat uang masuk." : `${ARO_LABEL[d.aro]}: catat perpanjangannya.`;
    out.push({
      // Id berganti saat jatuh tempo tiba, supaya muncul lagi sebagai belum dibaca
      id: `deposit:${d.id}:${v.daysLeft <= 0 ? "due" : "soon"}`,
      kind: "deposit",
      tone: v.daysLeft <= 0 ? "warning" : "info",
      title: `${d.name} jatuh tempo ${when}`,
      body: `Pokok ${input.fmt(d.amount)} + bunga bersih ${input.fmt(v.atMaturity.net)} di ${d.bank_name}. ${next}`,
      tab: "portfolio",
      priority: v.daysLeft <= 0 ? 1.5 : 2.6,
    });
  }
  return out;
}

export function buildNotifications(input: NotificationInput): AppNotification[] {
  const today = input.today ?? new Date();
  return [
    dailySummary(input, today),
    ...dueReminders(input, today),
    ...budgetAlerts(input, today),
    ...balanceAlerts(input),
    ...reimburseAlert(input, today),
    ...dcaReminders(input, today),
    ...priceAlerts(input, today),
    ...depositReminders(input, today),
  ].sort((a, b) => a.priority - b.priority);
}
