import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { StatementPasswordError, parseBankStatementPdf, statementRef } from "@/lib/bankStatementImport";

const MAX_BYTES = 4 * 1024 * 1024; // batas body request Vercel ±4,5 MB

function errorJson(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ status: "error", message, ...extra }, { status });
}

/**
 * Baca PDF e-statement -> daftar mutasi untuk pratinjau (belum disimpan).
 * Password PDF hanya dipakai untuk membuka file di memori, tidak disimpan atau dicatat.
 */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    const password = String(form.get("password") || "");
    if (!(file instanceof File)) return errorJson("Pilih file PDF e-statement.");
    if (file.size > MAX_BYTES) return errorJson("File terlalu besar (maks. 4 MB).");

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") return errorJson("File ini bukan PDF.");

    let parsed;
    try {
      parsed = await parseBankStatementPdf(bytes, password || undefined);
    } catch (e) {
      if (e instanceof StatementPasswordError) return errorJson(e.message, 400, { needsPassword: true });
      return errorJson("PDF tidak bisa dibaca. Pastikan ini file e-statement asli dari aplikasi bank.");
    }
    if (!parsed.accountNo || parsed.rows.length === 0) {
      return errorJson("Tabel mutasi tidak terbaca. Saat ini yang didukung: e-statement Bank Neo Commerce.");
    }

    const refs = parsed.rows.filter((r) => r.kind === "interest").map((r) => statementRef(parsed.accountNo!, r));
    const existing = refs.length
      ? await prisma.transaction.findMany({ where: { externalRef: { in: refs } }, select: { externalRef: true } })
      : [];

    return NextResponse.json({ status: "success", data: { ...parsed, existingRefs: existing.map((e) => e.externalRef) } });
  } catch (error: unknown) {
    return errorJson(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
