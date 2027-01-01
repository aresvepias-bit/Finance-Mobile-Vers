import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fetchQuote } from "@/lib/investmentPrices";
import { PRICE_TTL_MS, type InvestmentAssetRecord, type InvestmentKind, type TradeSide } from "@/lib/investments";

export const investmentInclude = {
  trades: { include: { bank: { select: { name: true } } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.InvestmentAssetInclude;

type AssetWithTrades = Prisma.InvestmentAssetGetPayload<{ include: typeof investmentInclude }>;

const ymd = (d: Date) => d.toISOString().split("T")[0];
const n = (v: Prisma.Decimal | null) => (v == null ? null : Number(v));

export function formatAsset(a: AssetWithTrades): InvestmentAssetRecord {
  return {
    id: a.id,
    kind: a.kind as InvestmentKind,
    symbol: a.symbol,
    name: a.name,
    price_source: a.priceSource === "manual" ? "manual" : "auto",
    manual_price: n(a.manualPrice),
    last_price: n(a.lastPrice),
    prev_close: n(a.prevClose),
    last_price_source: a.lastPriceSource,
    last_price_at: a.lastPriceAt ? a.lastPriceAt.toISOString() : null,
    trades: a.trades.map((t) => ({
      id: t.id,
      side: t.side as TradeSide,
      date: ymd(t.date),
      quantity: Number(t.quantity),
      price: Number(t.price),
      fee: Number(t.fee),
      broker: t.broker,
      note: t.note,
      bank_id: t.bankId,
      bank_name: t.bank?.name ?? null,
      transaction_id: t.transactionId,
      created_at: t.createdAt.toISOString(),
    })),
  };
}

export async function listInvestments(): Promise<InvestmentAssetRecord[]> {
  const assets = await prisma.investmentAsset.findMany({ include: investmentInclude, orderBy: [{ kind: "asc" }, { symbol: "asc" }] });
  return assets.map(formatAsset);
}

export interface PriceRefreshResult {
  updated: number;
  failed: { symbol: string; message: string }[];
}

/**
 * Perbarui harga aset yang harganya basi (atau semua bila force).
 * Aset dengan harga manual tetap diambil harganya, sebagai pembanding.
 */
export async function refreshPrices(options: { force?: boolean; assetIds?: string[] } = {}): Promise<PriceRefreshResult> {
  const assets = await prisma.investmentAsset.findMany({
    where: options.assetIds ? { id: { in: options.assetIds } } : undefined,
    select: { id: true, kind: true, symbol: true, name: true, lastPriceAt: true },
  });
  const now = Date.now();
  const due = assets.filter((a) => options.force || !a.lastPriceAt || now - a.lastPriceAt.getTime() > PRICE_TTL_MS);
  const failed: PriceRefreshResult["failed"] = [];
  let updated = 0;
  await Promise.all(
    due.map(async (a) => {
      try {
        const q = await fetchQuote(a.kind as InvestmentKind, a.symbol);
        await prisma.investmentAsset.update({
          where: { id: a.id },
          data: {
            lastPrice: q.price,
            prevClose: q.prevClose,
            lastPriceSource: q.source,
            lastPriceAt: new Date(),
            ...(a.name ? {} : { name: q.name }),
          },
        });
        updated++;
      } catch (error) {
        failed.push({ symbol: a.symbol, message: error instanceof Error ? error.message : "Gagal mengambil harga" });
      }
    })
  );
  return { updated, failed };
}
