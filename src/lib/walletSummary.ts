// Ringkasan per dompet (Pribadi, Kontrakan, ...) untuk Dashboard mode "Semua".
// Aturan hitung sama dengan Dashboard:
// - Aset = saldo rekening/e-wallet (bukan kartu kredit/paylater) + deposito aktif + kripto (kripto ikut dompet Pribadi)
// - Hutang kartu = saldo minus kartu kredit/paylater
// - Pemasukan/pengeluaran bulan terpilih, tanpa transfer; reimburse kantor dipisah dari pemasukan

import { isReimburseTransaction, SYSTEM_CATEGORY_NAMES } from "./categories";

export const DEFAULT_WALLET = "Pribadi";

interface BankLike {
  id: string;
  wallet_name?: string | null;
  account_type?: string;
  currentBalance?: number | string;
}

interface TxLike {
  type: string;
  date?: string;
  amount: number | string;
  bankId?: string;
  bank?: string;
  categoryName?: string | null;
  category?: string | null;
}

interface DepositLike {
  bank_id?: string;
  status?: string;
  amount?: number | string;
}

interface CryptoLike {
  value_idr?: number | string;
}

export interface WalletSummary {
  name: string;
  accountCount: number;
  cash: number;
  deposits: number;
  crypto: number;
  totalAssets: number;
  cardDebt: number;
  netWorth: number;
  income: number;
  reimburse: number;
  expense: number;
  cashflow: number;
}

export function summarizeWallets(input: {
  wallets: string[];
  banks: BankLike[];
  transactions: TxLike[];
  deposits: DepositLike[];
  cryptos: CryptoLike[];
  /** Nilai pasar saham & kripto (dianggap milik dompet Pribadi). */
  investmentValue?: number;
  month: string; // YYYY-MM
}): WalletSummary[] {
  const walletOfBank = new Map(input.banks.map((b) => [b.id, b.wallet_name || DEFAULT_WALLET]));
  const byName = new Map<string, WalletSummary>(
    input.wallets.map((name) => [
      name,
      { name, accountCount: 0, cash: 0, deposits: 0, crypto: 0, totalAssets: 0, cardDebt: 0, netWorth: 0, income: 0, reimburse: 0, expense: 0, cashflow: 0 },
    ])
  );
  const get = (name: string | undefined) => (name ? byName.get(name) : undefined);

  for (const b of input.banks) {
    const w = get(walletOfBank.get(b.id));
    if (!w) continue;
    w.accountCount++;
    const bal = Number(b.currentBalance) || 0;
    if (b.account_type === "credit_card" || b.account_type === "paylater") {
      if (bal < 0) w.cardDebt += Math.abs(bal);
    } else {
      w.cash += bal;
    }
  }

  for (const d of input.deposits) {
    if (d.status !== "active") continue;
    const w = get(d.bank_id ? walletOfBank.get(d.bank_id) : undefined);
    if (w) w.deposits += Number(d.amount) || 0;
  }

  const personal = get(DEFAULT_WALLET);
  if (personal) personal.crypto = input.cryptos.reduce((s, c) => s + (Number(c.value_idr) || 0), 0) + (input.investmentValue || 0);

  for (const t of input.transactions) {
    if (t.date?.slice(0, 7) !== input.month) continue;
    const w = get(walletOfBank.get(t.bankId ?? t.bank ?? ""));
    if (!w) continue;
    const name = t.categoryName || t.category || "";
    if (SYSTEM_CATEGORY_NAMES.includes(name)) continue;
    const amt = Number(t.amount) || 0;
    if (isReimburseTransaction(t)) w.reimburse += amt;
    else if (t.type === "income") w.income += amt;
    else if (t.type === "expense") w.expense += amt;
  }

  return [...byName.values()].map((w) => {
    const totalAssets = w.cash + w.deposits + w.crypto;
    return { ...w, totalAssets, netWorth: totalAssets - w.cardDebt, cashflow: w.income + w.reimburse - w.expense };
  });
}
