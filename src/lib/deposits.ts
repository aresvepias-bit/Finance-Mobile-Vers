// Perhitungan deposito (dipakai server dan klien).
// Bunga dihitung harian seperti bank: pokok x bunga p.a. x hari / 365, lalu dipotong PPh final.
// PPh final bunga deposito 20%, kecuali saldo deposito + tabungan di bank itu <= Rp7,5 juta (tidak dipotong).

export type DepositStatus = "active" | "withdrawn" | "rolled";
export type AroMode = "none" | "principal" | "principal_interest";

export const TAX_PCT = 20;
export const TAX_FREE_LIMIT = 7_500_000;
export const TENOR_OPTIONS = [1, 3, 6, 12, 24] as const;

export const ARO_LABEL: Record<AroMode, string> = {
  none: "Tidak diperpanjang",
  principal: "ARO pokok, bunga ke rekening",
  principal_interest: "ARO pokok + bunga",
};

export interface DepositRecord {
  id: string;
  name: string;
  bank_id: string;
  bank_name: string;
  amount: number;
  rate: number; // % p.a.
  tenor: number; // bulan
  start_date: string; // YYYY-MM-DD
  maturity_date: string;
  status: DepositStatus;
  tax_pct: number;
  aro: AroMode;
  parent_id: string | null;
  closed_at: string | null;
  interest_paid: number | null;
  placement_tx_id: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const DAY = 86_400_000;

function parse(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function toYmdLocal(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Tambah bulan; tanggal 31 ke bulan yang lebih pendek jadi akhir bulan (31 Jan + 1 = 28/29 Feb). */
export function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

export function daysBetween(from: string, to: string) {
  return Math.round((parse(to) - parse(from)) / DAY);
}

export const defaultTaxPct = (amount: number) => (amount > 0 && amount <= TAX_FREE_LIMIT ? 0 : TAX_PCT);

/** Bunga bersih (setelah pajak) untuk sejumlah hari, dibulatkan ke rupiah. */
export function netInterest(amount: number, ratePct: number, taxPct: number, days: number) {
  const gross = (amount * (ratePct / 100) * Math.max(0, days)) / 365;
  const tax = gross * (taxPct / 100);
  return { gross: Math.round(gross), tax: Math.round(tax), net: Math.round(gross - tax) };
}

export interface DepositView {
  deposit: DepositRecord;
  days: number; // total hari tenor
  daysLeft: number; // minus = sudah lewat jatuh tempo
  progress: number; // 0-100
  isDue: boolean; // aktif dan sudah jatuh tempo
  atMaturity: { gross: number; tax: number; net: number };
  accruedNet: number; // bunga bersih berjalan sampai hari ini
  finalValue: number; // pokok + bunga bersih saat jatuh tempo
}

export function viewDeposit(d: DepositRecord, today = toYmdLocal(new Date())): DepositView {
  const days = Math.max(1, daysBetween(d.start_date, d.maturity_date));
  const elapsed = Math.min(days, Math.max(0, daysBetween(d.start_date, today)));
  const daysLeft = daysBetween(today, d.maturity_date);
  const atMaturity = netInterest(d.amount, d.rate, d.tax_pct, days);
  return {
    deposit: d,
    days,
    daysLeft,
    progress: (elapsed / days) * 100,
    isDue: d.status === "active" && daysLeft <= 0,
    atMaturity,
    accruedNet: netInterest(d.amount, d.rate, d.tax_pct, elapsed).net,
    finalValue: d.amount + atMaturity.net,
  };
}

/** Bunga bersih yang wajar saat dicairkan pada tanggal tertentu: penuh bila sudah jatuh tempo, 0 bila dicairkan lebih awal (umumnya bank tidak memberi bunga). */
export function payoutInterest(d: DepositRecord, date: string) {
  if (daysBetween(date, d.maturity_date) > 0) return 0;
  return netInterest(d.amount, d.rate, d.tax_pct, Math.max(1, daysBetween(d.start_date, d.maturity_date))).net;
}

export interface DepositTotals {
  principal: number;
  accruedNet: number;
  atMaturityNet: number;
  avgRate: number | null; // rata-rata bunga tertimbang pokok
  count: number;
  nextMaturity: DepositView | null;
  receivedThisYear: number;
  receivedAll: number;
}

export function summarizeDeposits(deposits: DepositRecord[], today = toYmdLocal(new Date())): DepositTotals {
  const active = deposits.filter((d) => d.status === "active").map((d) => viewDeposit(d, today));
  const principal = active.reduce((s, v) => s + v.deposit.amount, 0);
  const year = today.slice(0, 4);
  const closed = deposits.filter((d) => d.status !== "active" && d.interest_paid != null);
  return {
    principal,
    accruedNet: active.reduce((s, v) => s + v.accruedNet, 0),
    atMaturityNet: active.reduce((s, v) => s + v.atMaturity.net, 0),
    avgRate: principal > 0 ? active.reduce((s, v) => s + v.deposit.rate * v.deposit.amount, 0) / principal : null,
    count: active.length,
    nextMaturity: [...active].sort((a, b) => a.daysLeft - b.daysLeft)[0] ?? null,
    receivedThisYear: closed.filter((d) => (d.closed_at || "").startsWith(year)).reduce((s, d) => s + (d.interest_paid || 0), 0),
    receivedAll: closed.reduce((s, d) => s + (d.interest_paid || 0), 0),
  };
}

export const DEPOSIT_REMIND_DAYS = 7;
