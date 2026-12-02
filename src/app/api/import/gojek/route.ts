import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { categoryErrorResponse, resolveCategory } from "@/lib/categoryResolver";

function errorJson(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

interface ImportRow {
  ref: string;
  date: string;
  amount: number;
  description: string;
  categoryId: string;
  bankId: string;
  reimbursable: boolean;
}

/** Simpan transaksi hasil impor Gojek. Transaksi yang no. transaksinya sudah ada dilewati. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) return errorJson("Tidak ada transaksi yang dipilih.");
    if (rows.length > 500) return errorJson("Maksimal 500 transaksi sekali impor.");

    // Validasi semua baris dulu, baru simpan
    const bankIds = [...new Set(rows.map((r) => String(r.bankId || "")))];
    const banks = await prisma.bank.findMany({ where: { id: { in: bankIds } }, select: { id: true } });
    const knownBanks = new Set(banks.map((b) => b.id));
    const categoryCache = new Map<string, { rootId: string; subId: string | null }>();

    const data = [];
    for (const [i, r] of rows.entries()) {
      const n = i + 1;
      const ref = String(r.ref || "").trim();
      const amount = Number(r.amount);
      if (!ref) return errorJson(`Baris ${n}: no. transaksi kosong.`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))) return errorJson(`Baris ${n}: tanggal tidak valid.`);
      if (!(amount > 0)) return errorJson(`Baris ${n}: nominal tidak valid.`);
      if (!knownBanks.has(String(r.bankId))) return errorJson(`Baris ${n}: pilih rekening pembayaran.`);
      if (!r.categoryId) return errorJson(`Baris ${n}: pilih kategori.`);
      if (!categoryCache.has(r.categoryId)) categoryCache.set(r.categoryId, await resolveCategory(r.categoryId, "expense"));
      const { rootId, subId } = categoryCache.get(r.categoryId)!;

      data.push({
        type: "expense",
        categoryId: rootId,
        subCategoryId: subId,
        amount,
        date: new Date(r.date),
        description: String(r.description || "").slice(0, 200),
        bankId: String(r.bankId),
        reimbursable: r.reimbursable === true,
        externalRef: ref,
      });
    }

    // skipDuplicates: no. transaksi yang sudah ada (unik) tidak dibuat lagi
    const result = await prisma.transaction.createMany({ data, skipDuplicates: true });
    const skipped = data.length - result.count;

    return NextResponse.json({
      status: "success",
      message: `${result.count} transaksi Gojek tersimpan${skipped ? `, ${skipped} dilewati karena sudah pernah diimpor` : ""}.`,
      data: { created: result.count, skipped },
    });
  } catch (error: unknown) {
    const catErr = categoryErrorResponse(error);
    if (catErr) return catErr;
    return errorJson(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
