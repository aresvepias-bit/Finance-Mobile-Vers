import { prisma } from "@/lib/db";
import type { AroMode, DepositRecord, DepositStatus } from "@/lib/deposits";

const ymd = (d: Date) => d.toISOString().split("T")[0];

export async function listDeposits(): Promise<DepositRecord[]> {
  const rows = await prisma.deposit.findMany({ include: { bank: { select: { name: true } } }, orderBy: [{ maturityDate: "asc" }] });
  return rows.map((d) => ({
    id: d.id,
    name: d.name,
    bank_id: d.bankId,
    bank_name: d.bank.name,
    amount: Number(d.amount),
    rate: Number(d.rate),
    tenor: d.tenor,
    start_date: ymd(d.startDate),
    maturity_date: ymd(d.maturityDate),
    status: (["active", "withdrawn", "rolled"].includes(d.status) ? d.status : "active") as DepositStatus,
    tax_pct: Number(d.taxPct),
    aro: (["none", "principal", "principal_interest"].includes(d.aro) ? d.aro : "none") as AroMode,
    parent_id: d.parentId,
    closed_at: d.closedAt ? ymd(d.closedAt) : null,
    interest_paid: d.interestPaid == null ? null : Number(d.interestPaid),
    placement_tx_id: d.placementTxId,
  }));
}
