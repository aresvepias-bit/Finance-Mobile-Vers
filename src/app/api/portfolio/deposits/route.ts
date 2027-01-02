import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { TRANSFER_IN, TRANSFER_OUT } from "@/lib/categories";
import { getSystemCategory } from "@/lib/categoryResolver";
import { listDeposits } from "@/lib/depositServer";
import { addMonthsYmd, daysBetween, defaultTaxPct, type AroMode } from "@/lib/deposits";

// Penempatan = Transfer Keluar dari rekening (uang pindah jadi deposito, bukan belanja).
// Pencairan = Transfer Masuk pokok + pemasukan "Bunga Deposito" (uang baru, ikut laporan pemasukan).
// Perpanjangan (ARO) = deposito lama ditutup "rolled", dibuat deposito baru mulai tanggal jatuh tempo.

const INTEREST_CATEGORY = "Bunga Deposito";
const AROS: AroMode[] = ["none", "principal", "principal_interest"];

function fail(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}
const ok = (message: string, data?: unknown) => NextResponse.json({ status: "success", message, data });
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Internal server error");
const isYmd = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const rupiah = (v: number) => `Rp${new Intl.NumberFormat("id-ID").format(Math.round(v))}`;
const ymd = (d: Date) => d.toISOString().split("T")[0];

function parseTerms(body: Record<string, unknown>) {
  const amount = Number(body.amount);
  const rate = Number(body.rate);
  const tenor = Number(body.tenor);
  if (!Number.isFinite(amount) || amount <= 0) return "Nominal deposito harus lebih dari 0.";
  if (!Number.isFinite(rate) || rate <= 0 || rate > 30) return "Bunga harus antara 0 dan 30% per tahun.";
  if (!Number.isInteger(tenor) || tenor < 1 || tenor > 60) return "Tenor harus 1 sampai 60 bulan.";
  const taxPct = body.taxPct === undefined || body.taxPct === null || body.taxPct === "" ? defaultTaxPct(amount) : Number(body.taxPct);
  if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 100) return "Pajak bunga harus 0 sampai 100%.";
  const aro = (body.aro ?? "none") as AroMode;
  if (!AROS.includes(aro)) return "Pilihan perpanjangan tidak valid.";
  return { amount: Math.round(amount * 100) / 100, rate, tenor, taxPct, aro };
}

async function debitBank(id: unknown) {
  const bank = id ? await prisma.bank.findUnique({ where: { id: String(id) } }) : null;
  if (!bank) throw new Error("Rekening tidak ditemukan.");
  if (bank.accountType === "credit_card" || bank.accountType === "paylater") throw new Error("Deposito tidak bisa dari kartu kredit atau paylater.");
  return bank;
}

export async function GET() {
  try {
    return NextResponse.json({ status: "success", data: await listDeposits() });
  } catch (error) {
    return fail(errMsg(error), 500);
  }
}

/** Tempatkan deposito baru. recordTransfer=false untuk deposito lama yang uangnya sudah tidak ada di saldo rekening aplikasi. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim().slice(0, 80);
    if (!name) return fail("Nama deposito wajib diisi.");
    if (!isYmd(body.startDate)) return fail("Tanggal mulai tidak valid.");
    const terms = parseTerms(body);
    if (typeof terms === "string") return fail(terms);
    let bank;
    try {
      bank = await debitBank(body.bankId);
    } catch (e) {
      return fail(errMsg(e));
    }
    const maturity = addMonthsYmd(body.startDate, terms.tenor);
    const recordTransfer = body.recordTransfer !== false;

    await prisma.$transaction(async (tx) => {
      let placementTxId: string | null = null;
      if (recordTransfer) {
        const category = await getSystemCategory(TRANSFER_OUT, "expense");
        const t = await tx.transaction.create({
          data: { type: "expense", categoryId: category.id, amount: terms.amount, date: new Date(body.startDate), description: `Deposito: Penempatan ${name}`, bankId: bank.id },
        });
        placementTxId = t.id;
      }
      await tx.deposit.create({
        data: { name, bankId: bank.id, ...terms, startDate: new Date(body.startDate), maturityDate: new Date(maturity), status: "active", placementTxId },
      });
    });
    return ok(`${name} ${rupiah(terms.amount)} tersimpan, jatuh tempo ${maturity}${recordTransfer ? `. Saldo ${bank.name} berkurang` : ""}.`);
  } catch (error) {
    return fail(errMsg(error), 500);
  }
}

/**
 * action "withdraw": cairkan (pokok + bunga bersih ke rekening).
 * action "rollover": perpanjang; bunga ke rekening (ARO pokok) atau ditambah ke pokok (ARO pokok + bunga).
 * action "update": ubah nama / pilihan ARO / pajak deposito aktif.
 */
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const dep = body.id ? await prisma.deposit.findUnique({ where: { id: String(body.id) } }) : null;
    if (!dep) return fail("Deposito tidak ditemukan.", 404);
    const amount = Number(dep.amount);

    if (body.action === "update") {
      if (dep.status !== "active") return fail("Deposito ini sudah ditutup.");
      const data: Record<string, unknown> = {};
      if (body.name !== undefined) {
        const name = String(body.name).trim().slice(0, 80);
        if (!name) return fail("Nama deposito wajib diisi.");
        data.name = name;
      }
      if (body.aro !== undefined) {
        if (!AROS.includes(body.aro)) return fail("Pilihan perpanjangan tidak valid.");
        data.aro = body.aro;
      }
      if (body.taxPct !== undefined) {
        const t = Number(body.taxPct);
        if (!Number.isFinite(t) || t < 0 || t > 100) return fail("Pajak bunga harus 0 sampai 100%.");
        data.taxPct = t;
      }
      await prisma.deposit.update({ where: { id: dep.id }, data });
      return ok("Deposito diperbarui.");
    }

    if (dep.status !== "active") return fail("Deposito ini sudah dicairkan atau diperpanjang.");
    const interest = Math.round(Number(body.interest ?? 0));
    if (!Number.isFinite(interest) || interest < 0) return fail("Bunga tidak boleh minus.");

    if (body.action === "withdraw") {
      const date = isYmd(body.date) ? body.date : ymd(new Date());
      if (daysBetween(ymd(dep.startDate), date) < 0) return fail("Tanggal cair tidak boleh sebelum tanggal mulai.");
      let bank;
      try {
        bank = await debitBank(body.bankId || dep.bankId);
      } catch (e) {
        return fail(errMsg(e));
      }
      await prisma.$transaction(async (tx) => {
        const inCat = await getSystemCategory(TRANSFER_IN, "income");
        const payout = await tx.transaction.create({
          data: { type: "income", categoryId: inCat.id, amount, date: new Date(date), description: `Deposito: Pencairan pokok ${dep.name}`, bankId: bank.id },
        });
        let interestTxId: string | null = null;
        if (interest > 0) {
          const cat = await getSystemCategory(INTEREST_CATEGORY, "income");
          const t = await tx.transaction.create({
            data: { type: "income", categoryId: cat.id, amount: interest, date: new Date(date), description: `Bunga ${dep.name}`, bankId: bank.id },
          });
          interestTxId = t.id;
        }
        await tx.deposit.update({
          where: { id: dep.id },
          data: { status: "withdrawn", closedAt: new Date(date), interestPaid: interest, payoutTxId: payout.id, interestTxId },
        });
      });
      return ok(`${dep.name} dicairkan: ${rupiah(amount + interest)} masuk ke ${bank.name}.`);
    }

    if (body.action === "rollover") {
      const maturity = ymd(dep.maturityDate);
      const rate = body.rate === undefined ? Number(dep.rate) : Number(body.rate);
      const tenor = body.tenor === undefined ? dep.tenor : Number(body.tenor);
      const capitalize = body.capitalize === undefined ? dep.aro === "principal_interest" : !!body.capitalize;
      const newAmount = capitalize ? amount + interest : amount;
      const terms = parseTerms({ amount: newAmount, rate, tenor, taxPct: body.taxPct ?? Number(dep.taxPct), aro: body.aro ?? (dep.aro === "none" ? "principal" : dep.aro) });
      if (typeof terms === "string") return fail(terms);
      const newMaturity = addMonthsYmd(maturity, terms.tenor);
      await prisma.$transaction(async (tx) => {
        let interestTxId: string | null = null;
        let capitalTxId: string | null = null;
        if (interest > 0) {
          // Bunga tetap dicatat sebagai pemasukan; bila ditambah ke pokok, langsung ditransfer balik ke deposito
          const cat = await getSystemCategory(INTEREST_CATEGORY, "income");
          const t = await tx.transaction.create({
            data: { type: "income", categoryId: cat.id, amount: interest, date: new Date(maturity), description: `Bunga ${dep.name}`, bankId: dep.bankId },
          });
          interestTxId = t.id;
          if (capitalize) {
            const outCat = await getSystemCategory(TRANSFER_OUT, "expense");
            const c = await tx.transaction.create({
              data: { type: "expense", categoryId: outCat.id, amount: interest, date: new Date(maturity), description: `Deposito: Bunga ditambah ke pokok ${dep.name}`, bankId: dep.bankId },
            });
            capitalTxId = c.id;
          }
        }
        await tx.deposit.update({ where: { id: dep.id }, data: { status: "rolled", closedAt: new Date(maturity), interestPaid: interest, interestTxId, capitalTxId } });
        await tx.deposit.create({
          data: { name: dep.name, bankId: dep.bankId, ...terms, startDate: new Date(maturity), maturityDate: new Date(newMaturity), status: "active", parentId: dep.id },
        });
      });
      return ok(`${dep.name} diperpanjang ${terms.tenor} bulan, pokok ${rupiah(newAmount)}, jatuh tempo ${newMaturity}.`);
    }

    return fail("Aksi tidak dikenal.");
  } catch (error) {
    return fail(errMsg(error), 500);
  }
}

/** Hapus deposito beserta transaksi rekening terkait. Menghapus hasil perpanjangan membuka lagi deposito sebelumnya. */
export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fail("ID deposito wajib diisi.");
    const dep = await prisma.deposit.findUnique({ where: { id } });
    if (!dep) return fail("Deposito tidak ditemukan.", 404);
    const child = await prisma.deposit.findFirst({ where: { parentId: id }, select: { id: true } });
    if (child) return fail("Deposito ini sudah diperpanjang. Hapus deposito perpanjangannya dulu.");

    await prisma.$transaction(async (tx) => {
      const txIds = [dep.placementTxId, dep.payoutTxId, dep.interestTxId, dep.capitalTxId].filter((v): v is string => !!v);
      await tx.deposit.delete({ where: { id } });
      if (txIds.length) await tx.transaction.deleteMany({ where: { id: { in: txIds } } });
      if (dep.parentId) {
        const parent = await tx.deposit.findUnique({ where: { id: dep.parentId } });
        if (parent && parent.status === "rolled") {
          const parentTx = [parent.interestTxId, parent.capitalTxId].filter((v): v is string => !!v);
          if (parentTx.length) await tx.transaction.deleteMany({ where: { id: { in: parentTx } } });
          await tx.deposit.update({ where: { id: parent.id }, data: { status: "active", closedAt: null, interestPaid: null, interestTxId: null, capitalTxId: null } });
        }
      }
    });
    return ok(dep.parentId ? "Perpanjangan dihapus, deposito sebelumnya aktif lagi." : "Deposito dan transaksi rekening terkait dihapus.");
  } catch (error) {
    return fail(errMsg(error), 500);
  }
}
