import { NextResponse } from "next/server";
import { listInvestments, refreshPrices } from "@/lib/investmentServer";

// GET supaya akun Viewer juga bisa menyegarkan harga: hanya menyimpan cache harga publik, bukan data keuangan.
// ?force=1 mengambil ulang semua harga; tanpa force hanya yang sudah lewat 15 menit.
export async function GET(request: Request) {
  try {
    const force = new URL(request.url).searchParams.get("force") === "1";
    const result = await refreshPrices({ force });
    return NextResponse.json({ status: "success", data: { ...result, assets: await listInvestments() } });
  } catch (error) {
    return NextResponse.json({ status: "error", message: error instanceof Error ? error.message : "Internal server error" }, { status: 500 });
  }
}
