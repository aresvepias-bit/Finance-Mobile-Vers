// Limit reimburse kantor per bulan.
// Pengeluaran yang dicentang "Ditanggung reimburse kantor" dihitung urut tanggal:
// selama limit bulan itu masih ada -> ditanggung kantor; setelah limit habis -> jadi tanggungan pribadi.
// Bila limit belum diatur, batasnya = reimburse yang sudah diterima bulan itu.
import { isReimburseTransaction } from "./categories";

interface TxLike {
  id: string;
  type: string;
  date?: string;
  amount: number | string;
  reimbursable?: boolean;
  categoryName?: string | null;
  category?: string | null;
}

export interface MonthCoverage {
  limit: number; // batas yang dipakai bulan ini
  limitSource: "setting" | "received"; // dari pengaturan, atau dari reimburse yang diterima
  received: number; // reimburse kantor yang masuk bulan ini
  cost: number; // total biaya kerja (dicentang)
  covered: number; // bagian yang ditanggung kantor (<= limit)
  personal: number; // bagian yang lewat limit (tanggungan pribadi)
  remaining: number; // sisa limit
  count: number;
}

export interface TxCoverage {
  covered: number;
  personal: number;
}

/** Cakupan reimburse per bulan + per transaksi. `transactions` urut terbaru dulu (seperti data aplikasi). */
export function computeReimburseCoverage(transactions: TxLike[], limitSetting: number | null | undefined) {
  const limit = limitSetting && limitSetting > 0 ? limitSetting : null;
  const received: Record<string, number> = {};
  const work: Record<string, { t: TxLike; idx: number }[]> = {};

  transactions.forEach((t, idx) => {
    const month = t.date?.slice(0, 7);
    if (!month) return;
    if (isReimburseTransaction(t)) received[month] = (received[month] || 0) + (Number(t.amount) || 0);
    else if (t.type === "expense" && t.reimbursable) (work[month] ??= []).push({ t, idx });
  });

  const months: Record<string, MonthCoverage> = {};
  const byId = new Map<string, TxCoverage>();
  const allMonths = new Set([...Object.keys(received), ...Object.keys(work)]);

  for (const month of allMonths) {
    const cap = limit ?? (received[month] || 0);
    // Urut tanggal lama -> baru; di hari yang sama, yang dicatat lebih dulu (indeks lebih besar) didahulukan
    const list = (work[month] || []).sort((a, b) => (a.t.date || "").localeCompare(b.t.date || "") || b.idx - a.idx);
    let used = 0;
    let cost = 0;
    for (const { t } of list) {
      const amt = Number(t.amount) || 0;
      const covered = Math.max(0, Math.min(amt, cap - used));
      used += covered;
      cost += amt;
      byId.set(t.id, { covered, personal: amt - covered });
    }
    months[month] = {
      limit: cap,
      limitSource: limit ? "setting" : "received",
      received: received[month] || 0,
      cost,
      covered: used,
      personal: cost - used,
      remaining: Math.max(0, cap - used),
      count: list.length,
    };
  }

  return { months, byId };
}
