// Autodebet cicilan: catat otomatis cicilan yang sudah jatuh tempo sebagai pengeluaran
// dari rekening pembayaran. Dijalankan setiap data dimuat (GET /api/batch).
import { prisma } from "@/lib/db";
import { resolveCategory } from "@/lib/categoryResolver";
import { dueDateForPeriod } from "@/lib/installments";

export interface AutoDebitResult {
  name: string;
  period: number;
  tenor: number;
  amount: number;
  date: string; // YYYY-MM-DD
  bankName: string;
}

/** Batas cicilan yang dicatat sekali jalan, supaya data yang keliru tidak membuat ratusan transaksi. */
const MAX_PER_RUN = 24;

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Tanggal hari ini di WIB sebagai Date lokal (00:00), sama seperti hasil dueDateForPeriod. */
function todayInJakarta() {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(y, m - 1, d);
}

/** Tanggal kolom @db.Date (UTC tengah malam) sebagai Date lokal. */
function dbDateToLocal(d: Date) {
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export async function processAutoDebits(): Promise<AutoDebitResult[]> {
  const list = await prisma.installment.findMany({
    where: { autoDebitFrom: { not: null } },
    include: { bank: true, _count: { select: { payments: true } } },
  });
  if (list.length === 0) return [];

  const today = todayInJakarta();
  const results: AutoDebitResult[] = [];

  for (const inst of list) {
    const startYmd = inst.startDate.toISOString().split("T")[0];
    const from = dbDateToLocal(inst.autoDebitFrom!);
    const paid = inst.initialPaidCount + inst._count.payments;
    const nextDue = paid < inst.tenorMonths ? dueDateForPeriod(startYmd, paid + 1) : null;
    // Cek cepat tanpa transaksi database: belum ada yang perlu dicatat
    if (!nextDue || nextDue > today) continue;

    const { rootId, subId } = await resolveCategory(inst.categoryId, "expense");
    const amount = Number(inst.monthlyAmount);

    const created = await prisma.$transaction(async (tx) => {
      // Kunci per cicilan supaya dua permintaan bersamaan tidak mencatat periode yang sama dua kali
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${inst.id}))`;
      let period = inst.initialPaidCount + (await tx.installmentPayment.count({ where: { installmentId: inst.id } }));
      const out: AutoDebitResult[] = [];

      while (period < inst.tenorMonths && out.length < MAX_PER_RUN) {
        const due = dueDateForPeriod(startYmd, period + 1);
        if (due > today) break;
        // Cicilan yang jatuh tempo sebelum autodebet diaktifkan dibiarkan untuk dibayar manual
        if (due < from) break;
        period++;
        const trx = await tx.transaction.create({
          data: {
            type: "expense",
            categoryId: rootId,
            subCategoryId: subId,
            amount,
            date: new Date(ymd(due)),
            description: `Cicilan ${inst.name} ke-${period}/${inst.tenorMonths} (autodebet)`,
            bankId: inst.bankId,
          },
        });
        await tx.installmentPayment.create({
          data: { installmentId: inst.id, transactionId: trx.id, periodNumber: period },
        });
        out.push({ name: inst.name, period, tenor: inst.tenorMonths, amount, date: ymd(due), bankName: inst.bank.name });
      }
      return out;
    });
    results.push(...created);
  }
  return results;
}
