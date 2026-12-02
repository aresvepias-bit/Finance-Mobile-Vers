import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseGojekPdf } from "@/lib/gojekImport";

const MAX_BYTES = 4 * 1024 * 1024; // batas body request Vercel ±4,5 MB

function errorJson(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

/** Baca PDF riwayat transaksi Gojek -> daftar transaksi untuk pratinjau (belum disimpan). */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return errorJson("Pilih file PDF riwayat transaksi Gojek.");
    if (file.size > MAX_BYTES) return errorJson("File terlalu besar (maks. 4 MB).");

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") return errorJson("File ini bukan PDF.");

    let parsed;
    try {
      parsed = await parseGojekPdf(bytes);
    } catch {
      return errorJson("PDF tidak bisa dibaca. Pastikan ini file asli dari menu Riwayat transaksi di aplikasi Gojek.");
    }
    if (parsed.rows.length === 0) {
      return errorJson("Tidak ada transaksi yang terbaca. Pastikan ini PDF Riwayat transaksi dari aplikasi Gojek.");
    }

    // Tandai transaksi yang sudah pernah diimpor
    const existing = await prisma.transaction.findMany({
      where: { externalRef: { in: parsed.rows.map((r) => r.ref) } },
      select: { externalRef: true },
    });

    return NextResponse.json({
      status: "success",
      data: { ...parsed, existingRefs: existing.map((e) => e.externalRef) },
    });
  } catch (error: unknown) {
    return errorJson(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
