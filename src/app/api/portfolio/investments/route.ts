import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { TRANSFER_IN, TRANSFER_OUT } from "@/lib/categories";
import { getSystemCategory } from "@/lib/categoryResolver";
import { fetchQuote } from "@/lib/investmentPrices";
import { investmentInclude, formatAsset, listInvestments } from "@/lib/investmentServer";
import {
  LOT_SIZE,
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
const isNotFound = (message: string) => /tidak (ditemukan|ada)|HTTP 404/i.test(message);

export async function GET() {
  try {
    return NextResponse.json({ status: "success", data: await listInvestments() });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/** Catat beli / jual. Bila rekening dipilih, dibuat transaksi Transfer Keluar (beli) / Transfer Masuk (jual). */
export async function POST(request: Request) {
  try {
    const body = await request.json();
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

    // Aset baru: cek kodenya ke sumber harga sekaligus ambil nama & harga awal.
    if (!asset) {
      let quote = null;
      try {
        quote = await fetchQuote(kind, symbol);
      } catch (e) {
        if (isNotFound(e instanceof Error ? e.message : "")) {
          return fail(kind === "stock" ? `Kode saham ${symbol} tidak ditemukan di bursa.` : `Koin ${symbol} tidak ditemukan di Indodax maupun CoinGecko.`);
        }
        // sumber harga sedang gangguan: tetap simpan, harga diambil lagi nanti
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
