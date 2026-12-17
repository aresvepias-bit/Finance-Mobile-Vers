// Saran nominal saat transfer ke kartu kredit / paylater (bayar tagihan).
// - "Lunasi semua"   = saldo minus rekening tujuan saat ini
// - "Pemakaian <bln>" = total pengeluaran (bukan transfer) dari rekening itu di bulan lalu & bulan ini,
//   dibatasi maksimal sebesar sisa tagihan supaya tidak menyarankan bayar lebih dari utangnya.

import { SYSTEM_CATEGORY_NAMES } from "./categories";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

interface BankLike {
  id: string;
  account_type?: string;
  currentBalance?: number | string;
}

interface TxLike {
  type: string;
  date?: string;
  amount: number | string;
  bankId?: string;
  categoryName?: string | null;
}

export interface PayoffSuggestion {
  key: string;
  label: string;
  amount: number;
}

export function isDebtAccount(bank?: BankLike | null) {
  return bank?.account_type === "paylater" || bank?.account_type === "credit_card";
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** `refDate` = tanggal transaksi yang sedang diisi (YYYY-MM-DD), untuk menentukan "bulan ini". */
export function buildPayoffSuggestions(
  bank: BankLike | null | undefined,
  transactions: TxLike[],
  refDate: string
): { outstanding: number; items: PayoffSuggestion[] } {
  if (!bank || !isDebtAccount(bank)) return { outstanding: 0, items: [] };

  const balance = Number(bank.currentBalance) || 0;
  const outstanding = balance < 0 ? Math.round(Math.abs(balance)) : 0;
  if (outstanding === 0) return { outstanding, items: [] };

  const items: PayoffSuggestion[] = [{ key: "all", label: "Lunasi semua", amount: outstanding }];

  const thisMonth = /^\d{4}-\d{2}/.test(refDate) ? refDate.slice(0, 7) : new Date().toISOString().slice(0, 7);
  const usage = (ym: string) =>
    transactions
      .filter(
        (t) =>
          t.bankId === bank.id &&
          t.type === "expense" &&
          !SYSTEM_CATEGORY_NAMES.includes(t.categoryName ?? "") &&
          (t.date ?? "").startsWith(ym)
      )
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  for (const [key, ym] of [["prev", shiftMonth(thisMonth, -1)], ["this", thisMonth]] as const) {
    const amount = Math.min(Math.round(usage(ym)), outstanding);
    // Lewati yang kosong atau sama dengan nominal yang sudah ada (mis. sama dengan "Lunasi semua")
    if (amount <= 0 || items.some((i) => i.amount === amount)) continue;
    items.push({ key, label: `Pemakaian ${MONTHS[Number(ym.slice(5, 7)) - 1]}`, amount });
  }

  return { outstanding, items };
}
