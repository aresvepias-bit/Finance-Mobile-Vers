// Helper minggu (Senin–Minggu) untuk "Catat Cepat" mode seminggu.
// Semua tanggal berupa string lokal "YYYY-MM-DD" supaya tidak bergeser karena zona waktu.

export const DAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function toYmd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fromYmd(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Senin dari minggu yang memuat `ymd`. */
export function weekStart(ymd: string) {
  const d = fromYmd(ymd);
  const offset = (d.getDay() + 6) % 7; // Senin = 0
  d.setDate(d.getDate() - offset);
  return toYmd(d);
}

export function shiftWeek(mondayYmd: string, weeks: number) {
  const d = fromYmd(mondayYmd);
  d.setDate(d.getDate() + weeks * 7);
  return toYmd(d);
}

/** 7 tanggal Senin–Minggu. */
export function weekDates(mondayYmd: string) {
  const d = fromYmd(mondayYmd);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return toYmd(x);
  });
}

/** Label rentang, mis. "15–21 Des 2026" atau "29 Des – 4 Jan 2027". */
export function weekLabel(mondayYmd: string) {
  const days = weekDates(mondayYmd);
  const a = fromYmd(days[0]);
  const b = fromYmd(days[6]);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MONTH_SHORT[b.getMonth()]} ${b.getFullYear()}`;
  const aYear = a.getFullYear() !== b.getFullYear() ? ` ${a.getFullYear()}` : "";
  return `${a.getDate()} ${MONTH_SHORT[a.getMonth()]}${aYear} – ${b.getDate()} ${MONTH_SHORT[b.getMonth()]} ${b.getFullYear()}`;
}

/** Hari kerja default: Sen–Jum, dan untuk minggu berjalan hanya sampai hari ini. */
export function defaultWorkdays(mondayYmd: string, todayYmd: string) {
  return weekDates(mondayYmd).filter((d, i) => i < 5 && d <= todayYmd);
}
