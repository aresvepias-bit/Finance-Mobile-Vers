import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isPriceAlert, type AlertType } from "@/lib/investments";

function fail(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

const TYPES: AlertType[] = ["price_below", "price_above", "day_move", "pl_below", "pl_above"];
const MAX_PER_ASSET = 10;

function parseValue(type: AlertType, raw: unknown): number | string {
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) return isPriceAlert(type) ? "Harga target harus lebih dari 0." : "Persen harus lebih dari 0.";
  if (!isPriceAlert(type) && v > 1000) return "Persen terlalu besar.";
  return v;
}

/** Tambah alert harga untuk satu aset. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const type = body.type as AlertType;
    if (!TYPES.includes(type)) return fail("Jenis alert tidak valid.");
    const asset = body.assetId ? await prisma.investmentAsset.findUnique({ where: { id: String(body.assetId) }, include: { _count: { select: { alerts: true } } } }) : null;
    if (!asset) return fail("Aset tidak ditemukan.", 404);
    if (asset._count.alerts >= MAX_PER_ASSET) return fail(`Maksimal ${MAX_PER_ASSET} alert per aset.`);
    const value = parseValue(type, body.value);
    if (typeof value === "string") return fail(value);
    await prisma.priceAlert.create({ data: { assetId: asset.id, type, value } });
    return NextResponse.json({ status: "success", message: `Alert ${asset.symbol} tersimpan.` });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

/** Nyalakan / matikan alert, atau ubah nilainya. */
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (!body.id) return fail("ID alert wajib diisi.");
    const alert = await prisma.priceAlert.findUnique({ where: { id: String(body.id) } });
    if (!alert) return fail("Alert tidak ditemukan.", 404);
    const data: Record<string, unknown> = {};
    if (body.active !== undefined) data.active = !!body.active;
    if (body.value !== undefined) {
      const value = parseValue(alert.type as AlertType, body.value);
      if (typeof value === "string") return fail(value);
      data.value = value;
    }
    await prisma.priceAlert.update({ where: { id: alert.id }, data });
    return NextResponse.json({ status: "success", message: body.active === false ? "Alert dimatikan." : "Alert diperbarui." });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fail("ID alert wajib diisi.");
    const res = await prisma.priceAlert.deleteMany({ where: { id } });
    if (res.count === 0) return fail("Alert tidak ditemukan.", 404);
    return NextResponse.json({ status: "success", message: "Alert dihapus." });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Internal server error", 500);
  }
}
