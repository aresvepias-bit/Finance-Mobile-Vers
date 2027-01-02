import { prisma } from "@/lib/db";
import { dailyInterestPrefix, monthlyInterestRef } from "@/lib/statementInterest";

/** Bulan yang bunganya sudah tercatat (versi total bulanan atau versi harian lama). */
export async function importedMonths(accountNo: string, months: string[]) {
  const found: string[] = [];
  for (const m of months) {
    const hit = await prisma.transaction.findFirst({
      where: { OR: [{ externalRef: monthlyInterestRef(accountNo, m) }, { externalRef: { startsWith: dailyInterestPrefix(accountNo, m) } }] },
      select: { id: true },
    });
    if (hit) found.push(m);
  }
  return found;
}
