// Bunga tabungan dari e-statement: dirangkum jadi satu pemasukan per bulan (dipakai server dan klien).

export interface InterestRowLike {
  date: string; // YYYY-MM-DD
  amount: number;
  balance: number | null; // saldo setelah bunga masuk
}

export interface MonthlyInterest {
  month: string; // YYYY-MM
  date: string; // tanggal bunga terakhir di bulan itu (tanggal transaksi)
  amount: number;
  days: number;
  firstDate: string;
  avgDaily: number;
  annualRate: number | null; // bunga harian / saldo sebelum bunga x 365, dirata-rata (%)
  description: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const round2 = (v: number) => Math.round(v * 100) / 100;
const rp = (v: number) => `Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(v))}`;

export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** No. referensi satu transaksi per bulan per rekening (cegah impor ganda). */
export const monthlyInterestRef = (accountNo: string, month: string) => `estmt:${accountNo}:${month}:interest-month`;
/** Awalan no. referensi versi harian (impor lama), supaya bulan yang sudah diimpor per hari tidak dicatat lagi. */
export const dailyInterestPrefix = (accountNo: string, month: string) => `estmt:${accountNo}:${month}-`;

export function summarizeInterestByMonth(rows: InterestRowLike[]): MonthlyInterest[] {
  const groups = new Map<string, InterestRowLike[]>();
  for (const r of rows) {
    if (!(r.amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    const m = r.date.slice(0, 7);
    groups.set(m, [...(groups.get(m) || []), r]);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, list]) => {
      const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
      const amount = round2(sorted.reduce((s, r) => s + r.amount, 0));
      const rates = sorted.filter((r) => r.balance != null && r.balance - r.amount > 0).map((r) => (r.amount / (r.balance! - r.amount)) * 365 * 100);
      const annualRate = rates.length ? rates.reduce((s, v) => s + v, 0) / rates.length : null;
      const days = sorted.length;
      const avgDaily = amount / days;
      const firstDay = Number(sorted[0].date.slice(8));
      const lastDay = Number(sorted.at(-1)!.date.slice(8));
      const range = firstDay === lastDay ? `${lastDay}` : `${firstDay}-${lastDay}`;
      const parts = [
        `Bunga tabungan ${monthLabel(month)}`,
        `${days} hari (${range} ${monthLabel(month).slice(0, 3)})`,
        `rata-rata ${rp(avgDaily)}/hari`,
        ...(annualRate != null ? [`setara ±${annualRate.toFixed(2).replace(".", ",")}% p.a.`] : []),
      ];
      return { month, date: sorted.at(-1)!.date, amount, days, firstDate: sorted[0].date, avgDaily, annualRate, description: parts.join(" · ") };
    });
}
