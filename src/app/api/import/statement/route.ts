import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { categoryErrorResponse, getSystemCategory, resolveCategory } from "@/lib/categoryResolver";
import { monthLabel, monthlyInterestRef, summarizeInterestByMonth, type InterestRowLike } from "@/lib/statementInterest";
import { importedMonths } from "@/lib/statementServer";

const DEFAULT_CATEGORY = "Bunga Tabungan";

function errorJson(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

/**
 * Simpan bunga tabungan dari e-statement: satu pemasukan per bulan (total bunga harian),
 * rinciannya di keterangan. Bulan yang sudah pernah diimpor dilewati.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rows: InterestRowLike[] = Array.isArray(body.rows)
      ? body.rows.map((r: Record<string, unknown>) => ({ date: String(r.date || ""), amount: Number(r.amount), balance: r.balance == null ? null : Number(r.balance) }))
      : [];
    const accountNo = String(body.accountNo || "");
    if (!/^\d{8,20}$/.test(accountNo)) return errorJson("No. rekening e-statement tidak valid.");
    if (rows.length === 0) return errorJson("Tidak ada bunga untuk disimpan.");
    if (rows.length > 400) return errorJson("Maksimal 400 baris sekali impor.");
    if (rows.some((r) => !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !(r.amount > 0) || r.amount > 100_000_000)) return errorJson("Ada baris bunga yang tidak valid.");

    const bank = body.bankId ? await prisma.bank.findUnique({ where: { id: String(body.bankId) } }) : null;
    if (!bank) return errorJson("Pilih rekening tujuan.");
    if (bank.accountType === "credit_card" || bank.accountType === "paylater") return errorJson("Bunga tabungan tidak bisa masuk ke kartu kredit atau paylater.");

    const { rootId, subId } = body.categoryId
      ? await resolveCategory(String(body.categoryId), "income")
      : { rootId: (await getSystemCategory(DEFAULT_CATEGORY, "income")).id, subId: null };

    const months = summarizeInterestByMonth(rows);
    const done = new Set(await importedMonths(accountNo, months.map((m) => m.month)));
    const fresh = months.filter((m) => !done.has(m.month));
    if (fresh.length) {
      await prisma.transaction.createMany({
        data: fresh.map((m) => ({
          type: "income",
          categoryId: rootId,
          subCategoryId: subId,
          amount: m.amount,
          date: new Date(m.date),
          description: m.description,
          bankId: bank.id,
          externalRef: monthlyInterestRef(accountNo, m.month),
        })),
        skipDuplicates: true,
      });
    }
    const fmt = (v: number) => `Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(v)}`;
    const saved = fresh.map((m) => `${monthLabel(m.month)} ${fmt(m.amount)}`).join(", ");
    const skipped = months.filter((m) => done.has(m.month)).map((m) => monthLabel(m.month));
    return NextResponse.json({
      status: "success",
      message: fresh.length
        ? `Bunga ${saved} tersimpan ke ${bank.name.trim()}${skipped.length ? `. ${skipped.join(", ")} sudah pernah diimpor` : ""}.`
        : `Bunga ${skipped.join(", ")} sudah pernah diimpor, tidak ada yang disimpan.`,
      data: { created: fresh.length, skipped: skipped.length },
    });
  } catch (error: unknown) {
    const catErr = categoryErrorResponse(error);
    if (catErr) return catErr;
    return errorJson(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
