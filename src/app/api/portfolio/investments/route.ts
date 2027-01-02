import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { TRANSFER_IN, TRANSFER_OUT } from "@/lib/categories";
import { getSystemCategory } from "@/lib/categoryResolver";
import { investmentInclude, formatAsset, listInvestments, verifySymbol } from "@/lib/investmentServer";
import {
  LOT_SIZE,
  advanceDueDate,
  computePosition,
  formatQuantity,
  isValidSymbol,
  normalizeSymbol,
  type InvestmentKind,
} from "@/lib/investments";

function fail(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

const rupiah = (v: number) => `Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(v)}`;
const DIVIDEND_CATEGORY = "Dividen";

export async function GET() {
  try {
    return NextResponse.json({ status: "success", data: await listInvestments() });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/**
 * Catat beli / jual / dividen. Bila rekening dipilih, dibuat transaksi rekening:
 * beli = Transfer Keluar, jual = Transfer Masuk (perpindahan aset, bukan belanja/pemasukan),
 * dividen = pemasukan kategori Dividen (uang baru, ikut laporan pemasukan).
 * planId (opsional): pembelian dari rencana beli rutin, jadwalnya maju ke bulan berikutnya.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body.side === "dividend") return addDividend(body);
    const kind = body.kind as InvestmentKind;
    if (kind !== "stock" && kind !== "crypto") return fail("Jenis aset harus saham atau kripto.");
    const symbol = normalizeSymbol(kind, String(body.symbol || ""));
    if (!isValidSymbol(kind, symbol)) {
      return fail(kind === "stock" ? "Kode saham harus 4 huruf, misal BBCA." : "Kode kripto tidak valid, misal BTC atau ETH.");
    }
    const side = body.side;
    if (side !== "buy" && side !== "sell") return fail("Jenis transaksi harus beli atau jual.");
    const date = String(body.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Tanggal tidak valid.");
    const quantity = Number(body.quantity);
    const price = Number(body.price);
    const fee = Number(body.fee || 0);
    if (!Number.isFinite(quantity) || quantity <= 0) return fail("Jumlah harus lebih dari 0.");
    if (kind === "stock" && !Number.isInteger(quantity)) return fail("Jumlah saham harus bilangan bulat (lembar).");
    if (!Number.isFinite(price) || price <= 0) return fail("Harga harus lebih dari 0.");
    if (!Number.isFinite(fee) || fee < 0) return fail("Fee tidak boleh minus.");
    const gross = quantity * price;
    const cash = side === "buy" ? gross + fee : gross - fee;
    if (cash <= 0) return fail("Fee lebih besar dari nilai penjualan.");

    const bankId: string | null = body.bankId ? String(body.bankId) : null;
    const bank = bankId ? await prisma.bank.findUnique({ where: { id: bankId } }) : null;
    if (bankId && !bank) return fail("Rekening tidak ditemukan.", 404);

    let asset = await prisma.investmentAsset.findUnique({ where: { kind_symbol: { kind, symbol } }, include: investmentInclude });

    if (side === "sell") {
      if (!asset) return fail(`Belum punya ${symbol}, tidak bisa dijual.`);
      try {
        computePosition([...formatAsset(asset).trades, { side, date, quantity, price, fee, created_at: new Date().toISOString() }]);
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Data tidak valid.");
      }
    }

    const planId: string | null = side === "buy" && body.planId ? String(body.planId) : null;
    const plan = planId ? await prisma.investmentPlan.findUnique({ where: { id: planId } }) : null;
    if (planId && !plan) return fail("Rencana beli rutin tidak ditemukan.", 404);
    if (plan && (plan.kind !== kind || plan.symbol !== symbol)) return fail("Rencana beli rutin tidak cocok dengan aset ini.");

    // Aset baru: cek kodenya ke sumber harga sekaligus ambil nama & harga awal.
    if (!asset) {
      let quote = null;
      try {
        quote = await verifySymbol(kind, symbol);
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Kode tidak dikenal.");
      }
      asset = await prisma.investmentAsset.create({
        data: {
          kind,
          symbol,
          name: (body.name && String(body.name).trim()) || quote?.name || null,
          ...(quote ? { lastPrice: quote.price, prevClose: quote.prevClose, lastPriceSource: quote.source, lastPriceAt: new Date() } : {}),
        },
        include: investmentInclude,
      });
    }

    const qtyText = formatQuantity(kind, quantity);
    const description = `${side === "buy" ? "Beli" : "Jual"} ${symbol} ${qtyText} @${rupiah(price)}`;
    const assetId = asset.id;

    const trade = await prisma.$transaction(async (tx) => {
      let transactionId: string | null = null;
      if (bank) {
        const category = side === "buy" ? await getSystemCategory(TRANSFER_OUT, "expense") : await getSystemCategory(TRANSFER_IN, "income");
        const linked = await tx.transaction.create({
          data: {
            type: side === "buy" ? "expense" : "income",
            categoryId: category.id,
            amount: Math.round(cash * 100) / 100,
            date: new Date(date),
            description: `Investasi: ${description}`,
            bankId: bank.id,
          },
        });
        transactionId = linked.id;
      }
      if (plan) {
        const current = plan.nextDue.toISOString().split("T")[0];
        await tx.investmentPlan.update({ where: { id: plan.id }, data: { nextDue: new Date(advanceDueDate(current, plan.dayOfMonth)) } });
      }
      return tx.investmentTrade.create({
        data: {
          assetId,
          side,
          date: new Date(date),
          quantity,
          price,
          fee,
          broker: body.broker ? String(body.broker).trim().slice(0, 60) : null,
          note: body.note ? String(body.note).trim().slice(0, 160) : null,
          bankId: bank?.id ?? null,
          transactionId,
        },
      });
    });

    return NextResponse.json({
      status: "success",
      message: `${description} tercatat${bank ? `, ${side === "buy" ? "dari" : "ke"} ${bank.name}` : ""}.`,
      data: { tradeId: trade.id, assetId, lots: kind === "stock" ? quantity / LOT_SIZE : undefined },
    });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/** Dividen: disimpan sebagai trade (quantity 1, price = uang diterima bersih), tidak mengubah modal. */
async function addDividend(body: Record<string, unknown>) {
  const kind = body.kind as InvestmentKind;
  if (kind !== "stock") return fail("Dividen hanya untuk saham.");
  const symbol = normalizeSymbol(kind, String(body.symbol || ""));
  const asset = await prisma.investmentAsset.findUnique({ where: { kind_symbol: { kind, symbol } } });
  if (!asset) return fail(`Belum ada ${symbol} di portofolio. Catat pembeliannya dulu.`);
  const date = String(body.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Tanggal tidak valid.");
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) return fail("Jumlah dividen harus lebih dari 0.");
  const bankId: string | null = body.bankId ? String(body.bankId) : null;
  const bank = bankId ? await prisma.bank.findUnique({ where: { id: bankId } }) : null;
  if (bankId && !bank) return fail("Rekening tidak ditemukan.", 404);
  const net = Math.round(amount * 100) / 100;
  const note = body.note ? String(body.note).trim().slice(0, 160) : null;

  await prisma.$transaction(async (tx) => {
    let transactionId: string | null = null;
    if (bank) {
      const category = await getSystemCategory(DIVIDEND_CATEGORY, "income");
      const linked = await tx.transaction.create({
        data: {
          type: "income",
          categoryId: category.id,
          amount: net,
          date: new Date(date),
          description: `Dividen ${symbol}${note ? ` (${note})` : ""}`,
          bankId: bank.id,
        },
      });
      transactionId = linked.id;
    }
    await tx.investmentTrade.create({
      data: { assetId: asset.id, side: "dividend", date: new Date(date), quantity: 1, price: net, fee: 0, note, bankId: bank?.id ?? null, transactionId },
    });
  });
  return NextResponse.json({ status: "success", message: `Dividen ${symbol} ${rupiah(net)} tercatat${bank ? ` ke ${bank.name}` : ""}.` });
}

/** Ubah nama aset atau atur harga manual. */
export async function PUT(request: Request) {
  try {
    const { id, name, priceSource, manualPrice } = await request.json();
    if (!id) return fail("ID aset wajib diisi.");
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = String(name).trim().slice(0, 80) || null;
    if (priceSource !== undefined) {
      if (priceSource !== "auto" && priceSource !== "manual") return fail("Sumber harga tidak valid.");
      data.priceSource = priceSource;
    }
    if (manualPrice !== undefined) {
      if (manualPrice === null || manualPrice === "") data.manualPrice = null;
      else {
        const v = Number(manualPrice);
        if (!Number.isFinite(v) || v <= 0) return fail("Harga manual harus lebih dari 0.");
        data.manualPrice = v;
      }
    }
    if (data.priceSource === "manual" && data.manualPrice == null) {
      const current = await prisma.investmentAsset.findUnique({ where: { id }, select: { manualPrice: true } });
      if (current?.manualPrice == null) return fail("Isi harga manual dulu.");
    }
    await prisma.investmentAsset.update({ where: { id }, data });
    return NextResponse.json({ status: "success", message: "Aset diperbarui." });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/** Hapus satu transaksi (?tradeId=) atau satu aset beserta seluruh transaksinya (?assetId=). Transaksi rekening terkait ikut dihapus. */
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tradeId = searchParams.get("tradeId");
    const assetId = searchParams.get("assetId");

    if (tradeId) {
      const trade = await prisma.investmentTrade.findUnique({ where: { id: tradeId } });
      if (!trade) return fail("Transaksi investasi tidak ditemukan.", 404);
      const asset = await prisma.investmentAsset.findUnique({ where: { id: trade.assetId }, include: investmentInclude });
      const remaining = formatAsset(asset!).trades.filter((t) => t.id !== tradeId);
      try {
        computePosition(remaining);
      } catch {
        return fail("Transaksi ini tidak bisa dihapus karena ada penjualan sesudahnya. Hapus penjualannya dulu.");
      }
      await prisma.$transaction(async (tx) => {
        await tx.investmentTrade.delete({ where: { id: tradeId } });
        if (trade.transactionId) await tx.transaction.deleteMany({ where: { id: trade.transactionId } });
      });
      return NextResponse.json({ status: "success", message: "Transaksi investasi dihapus." });
    }

    if (assetId) {
      const trades = await prisma.investmentTrade.findMany({ where: { assetId }, select: { transactionId: true } });
      const txIds = trades.map((t) => t.transactionId).filter((v): v is string => !!v);
      await prisma.$transaction(async (tx) => {
        await tx.investmentAsset.delete({ where: { id: assetId } });
        if (txIds.length) await tx.transaction.deleteMany({ where: { id: { in: txIds } } });
      });
      return NextResponse.json({ status: "success", message: "Aset dan seluruh transaksinya dihapus." });
    }

    return fail("Sertakan tradeId atau assetId.");
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
