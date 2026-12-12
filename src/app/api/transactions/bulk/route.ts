import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { SYSTEM_CATEGORY_NAMES } from "@/lib/categories";
import { categoryErrorResponse, resolveCategory } from "@/lib/categoryResolver";

// Ubah banyak transaksi sekaligus dari menu Riwayat Transaksi.
// action:
// - "reimbursable": tandai / hapus tanda "ditanggung reimburse kantor" (hanya pengeluaran non-transfer)
// - "category": ganti kategori (semua transaksi harus satu jenis dan bukan transfer)
// - "delete": hapus transaksi (sama seperti hapus satu per satu)

const MAX_IDS = 1000;

function bad(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const action = body?.action;
    const ids: unknown = body?.ids;

    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string" && id.length > 0)) {
      return bad("Pilih minimal satu transaksi.");
    }
    if (ids.length > MAX_IDS) return bad(`Maksimal ${MAX_IDS} transaksi sekali proses.`);
    const uniqueIds = [...new Set(ids as string[])];

    const found = await prisma.transaction.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, type: true, category: { select: { name: true, parentId: true } } },
    });
    if (found.length === 0) return bad("Transaksi tidak ditemukan. Muat ulang halaman.", 404);
    const isTransfer = (t: (typeof found)[number]) => !t.category.parentId && SYSTEM_CATEGORY_NAMES.includes(t.category.name);

    if (action === "reimbursable") {
      if (typeof body.reimbursable !== "boolean") return bad("Status reimburse tidak valid.");
      const eligible = found.filter((t) => t.type === "expense" && !isTransfer(t)).map((t) => t.id);
      if (eligible.length === 0) return bad("Hanya pengeluaran (bukan transfer) yang bisa ditandai ditanggung kantor.");
      const res = await prisma.transaction.updateMany({
        where: { id: { in: eligible } },
        data: { reimbursable: body.reimbursable },
      });
      const skipped = found.length - eligible.length;
      return NextResponse.json({
        status: "success",
        message: `${res.count} transaksi ${body.reimbursable ? "ditandai ditanggung kantor" : "dihapus tanda kantornya"}${
          skipped > 0 ? ` · ${skipped} dilewati (pemasukan/transfer)` : ""
        }`,
        data: { updated: res.count, skipped },
      });
    }

    if (action === "category") {
      if (found.some(isTransfer)) return bad("Transaksi transfer tidak bisa diganti kategorinya. Hapus centangnya dulu.");
      const types = new Set(found.map((t) => t.type));
      if (types.size > 1) return bad("Pilih transaksi yang jenisnya sama (semua pengeluaran atau semua pemasukan).");
      const [type] = [...types];
      const { rootId, subId } = await resolveCategory(body.categoryId, type);
      const res = await prisma.transaction.updateMany({
        where: { id: { in: found.map((t) => t.id) } },
        data: { categoryId: rootId, subCategoryId: subId },
      });
      return NextResponse.json({
        status: "success",
        message: `Kategori ${res.count} transaksi diperbarui`,
        data: { updated: res.count },
      });
    }

    if (action === "delete") {
      const res = await prisma.transaction.deleteMany({ where: { id: { in: found.map((t) => t.id) } } });
      return NextResponse.json({
        status: "success",
        message: `${res.count} transaksi dihapus`,
        data: { deleted: res.count },
      });
    }

    return bad("Aksi tidak dikenal.");
  } catch (error: unknown) {
    const catErr = categoryErrorResponse(error);
    if (catErr) return catErr;
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ status: "error", message }, { status: 500 });
  }
}
