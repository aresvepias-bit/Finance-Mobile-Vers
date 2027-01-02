import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { categoryErrorResponse, getSystemCategory, resolveCategory } from "@/lib/categoryResolver";
import { statementRef } from "@/lib/bankStatementImport";

const DEFAULT_CATEGORY = "Bunga Tabungan";

function errorJson(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

interface ImportRow {
  date: string;
  amount: number;
  seq: number;
}

/**
 * Simpan bunga tabungan harian dari e-statement sebagai pemasukan.
 * No. referensi dibentuk dari no. rekening + tanggal, jadi impor ulang file yang sama dilewati.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
    const accountNo = String(body.accountNo || "");
    if (!/^\d{8,20}$/.test(accountNo)) return errorJson("No. rekening e-statement tidak valid.");
    if (rows.length === 0) return errorJson("Tidak ada bunga yang dipilih.");
    if (rows.length > 400) return errorJson("Maksimal 400 baris sekali impor.");

    const bank = body.bankId ? await prisma.bank.findUnique({ where: { id: String(body.bankId) } }) : null;
    if (!bank) return errorJson("Pilih rekening tujuan.");
    if (bank.accountType === "credit_card" || bank.accountType === "paylater") return errorJson("Bunga tabungan tidak bisa masuk ke kartu kredit atau paylater.");

    const { rootId, subId } = body.categoryId
      ? await resolveCategory(String(body.categoryId), "income")
      : { rootId: (await getSystemCategory(DEFAULT_CATEGORY, "income")).id, subId: null };

    const data = [];
    for (const [i, r] of rows.entries()) {
      const n = i + 1;
      const amount = Math.round(Number(r.amount) * 100) / 100;
      const seq = Number(r.seq) || 1;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))) return errorJson(`Baris ${n}: tanggal tidak valid.`);
      if (!(amount > 0) || amount > 100_000_000) return errorJson(`Baris ${n}: nominal bunga tidak valid.`);
      data.push({
        type: "income",
        categoryId: rootId,
        subCategoryId: subId,
        amount,
        date: new Date(r.date),
        description: `Bunga tabungan ${bank.name.trim()}`,
        bankId: bank.id,
        externalRef: statementRef(accountNo, { date: r.date, kind: "interest", seq }),
      });
    }

    const result = await prisma.transaction.createMany({ data, skipDuplicates: true });
    const skipped = data.length - result.count;
    const total = data.reduce((s, d) => s + d.amount, 0);
    return NextResponse.json({
      status: "success",
      message: `${result.count} hari bunga tersimpan ke ${bank.name.trim()}${skipped ? `, ${skipped} dilewati karena sudah pernah diimpor` : ` (total Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(total)})`}.`,
      data: { created: result.count, skipped },
    });
  } catch (error: unknown) {
    const catErr = categoryErrorResponse(error);
    if (catErr) return catErr;
    return errorJson(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
