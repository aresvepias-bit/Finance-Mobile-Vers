import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { listInvestmentPlans, verifySymbol } from "@/lib/investmentServer";
import { advanceDueDate, firstDueDate, isValidSymbol, normalizeSymbol, type InvestmentKind } from "@/lib/investments";

function fail(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

const MIN_AMOUNT = 10_000;

function parseDay(v: unknown) {
  const d = Number(v);
  return Number.isInteger(d) && d >= 1 && d <= 28 ? d : null;
}

function parseAmount(v: unknown) {
  const a = Number(v);
  return Number.isFinite(a) && a >= MIN_AMOUNT ? Math.round(a) : null;
}

/** Hari ini menurut perangkat user (server Vercel pakai UTC, beda tanggal di pagi hari WIB). */
function clientToday(v: unknown) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date();
}

async function checkBank(bankId: unknown) {
  if (!bankId) return { id: null as string | null };
  const bank = await prisma.bank.findUnique({ where: { id: String(bankId) } });
  if (!bank) throw new Error("Rekening tidak ditemukan.");
  if (bank.accountType === "credit_card" || bank.accountType === "paylater") throw new Error("Beli rutin tidak bisa dari kartu kredit atau paylater.");
  return { id: bank.id };
}

export async function GET() {
  try {
    return NextResponse.json({ status: "success", data: await listInvestmentPlans() });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/** Buat rencana beli rutin. Tidak mencatat apa pun: user tetap konfirmasi tiap jatuh tempo. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const kind = body.kind as InvestmentKind;
    if (kind !== "stock" && kind !== "crypto") return fail("Jenis aset harus saham atau kripto.");
    const symbol = normalizeSymbol(kind, String(body.symbol || ""));
    if (!isValidSymbol(kind, symbol)) return fail(kind === "stock" ? "Kode saham harus 4 huruf, misal BBCA." : "Kode kripto tidak valid, misal BTC.");
    const amount = parseAmount(body.amount);
    if (amount == null) return fail(`Anggaran minimal Rp${MIN_AMOUNT.toLocaleString("id-ID")}.`);
    const day = parseDay(body.dayOfMonth);
    if (day == null) return fail("Tanggal beli harus 1 sampai 28.");
    let bank;
    try {
      bank = await checkBank(body.bankId);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Rekening tidak valid.");
    }
    const known = await prisma.investmentAsset.findUnique({ where: { kind_symbol: { kind, symbol } }, select: { id: true } });
    if (!known) {
      try {
        await verifySymbol(kind, symbol);
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Kode tidak dikenal.");
      }
    }
    const nextDue = firstDueDate(day, clientToday(body.today));
    await prisma.investmentPlan.create({
      data: {
        kind,
        symbol,
        amount,
        dayOfMonth: day,
        nextDue: new Date(nextDue),
        bankId: bank.id,
        broker: body.broker ? String(body.broker).trim().slice(0, 60) : null,
      },
    });
    return NextResponse.json({ status: "success", message: `Beli rutin ${symbol} tiap tanggal ${day} tersimpan. Pengingat pertama ${nextDue}.` });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/** Ubah rencana, jeda/aktifkan, atau lewati jadwal ini (skip: true). */
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (!body.id) return fail("ID rencana wajib diisi.");
    const plan = await prisma.investmentPlan.findUnique({ where: { id: String(body.id) } });
    if (!plan) return fail("Rencana beli rutin tidak ditemukan.", 404);
    const current = plan.nextDue.toISOString().split("T")[0];
    const today = clientToday(body.today);

    if (body.skip) {
      const next = advanceDueDate(current, plan.dayOfMonth);
      await prisma.investmentPlan.update({ where: { id: plan.id }, data: { nextDue: new Date(next) } });
      return NextResponse.json({ status: "success", message: `Jadwal ${plan.symbol} dilewati, berikutnya ${next}.` });
    }

    const data: Record<string, unknown> = {};
    if (body.amount !== undefined) {
      const amount = parseAmount(body.amount);
      if (amount == null) return fail(`Anggaran minimal Rp${MIN_AMOUNT.toLocaleString("id-ID")}.`);
      data.amount = amount;
    }
    if (body.dayOfMonth !== undefined) {
      const day = parseDay(body.dayOfMonth);
      if (day == null) return fail("Tanggal beli harus 1 sampai 28.");
      data.dayOfMonth = day;
      if (day !== plan.dayOfMonth) data.nextDue = new Date(firstDueDate(day, today));
    }
    if (body.bankId !== undefined) {
      try {
        data.bankId = (await checkBank(body.bankId)).id;
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Rekening tidak valid.");
      }
    }
    if (body.broker !== undefined) data.broker = body.broker ? String(body.broker).trim().slice(0, 60) : null;
    if (body.active !== undefined) {
      data.active = !!body.active;
      // Diaktifkan lagi setelah lama dijeda: mulai dari jadwal terdekat, bukan menumpuk yang terlewat
      if (body.active && !plan.active && current < firstDueDate(plan.dayOfMonth, today)) data.nextDue = new Date(firstDueDate(plan.dayOfMonth, today));
    }
    await prisma.investmentPlan.update({ where: { id: plan.id }, data });
    return NextResponse.json({ status: "success", message: "Rencana beli rutin diperbarui." });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fail("ID rencana wajib diisi.");
    const res = await prisma.investmentPlan.deleteMany({ where: { id } });
    if (res.count === 0) return fail("Rencana beli rutin tidak ditemukan.", 404);
    return NextResponse.json({ status: "success", message: "Rencana beli rutin dihapus. Riwayat pembeliannya tetap ada." });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
