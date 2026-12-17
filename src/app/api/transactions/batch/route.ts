import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { categoryErrorResponse, resolveCategory } from "@/lib/categoryResolver";

// Catat banyak pengeluaran/pemasukan sekaligus (mis. "Catat Cepat" mode seminggu: parkir Sen–Jum).
// Semua item disimpan dalam satu transaksi database: berhasil semua atau tidak sama sekali.
// Transfer tidak didukung di sini.

const MAX_ITEMS = 100;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface BatchItem {
  type: "expense" | "income";
  amount: number;
  date: string;
  description?: string;
  bankId: string;
  categoryId: string;
  reimbursable?: boolean;
}

function bad(message: string, status = 400) {
  return NextResponse.json({ status: "error", message }, { status });
}

function parseItem(raw: unknown): BatchItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const amount = Number(r.amount);
  if (r.type !== "expense" && r.type !== "income") return null;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (typeof r.date !== "string" || !DATE_RE.test(r.date) || Number.isNaN(Date.parse(r.date))) return null;
  if (typeof r.bankId !== "string" || !r.bankId) return null;
  if (typeof r.categoryId !== "string" || !r.categoryId) return null;
  return {
    type: r.type,
    amount,
    date: r.date,
    description: typeof r.description === "string" ? r.description.slice(0, 500) : "",
    bankId: r.bankId,
    categoryId: r.categoryId,
    reimbursable: r.reimbursable === true,
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const rawItems: unknown = body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) return bad("Tidak ada transaksi untuk dicatat.");
    if (rawItems.length > MAX_ITEMS) return bad(`Maksimal ${MAX_ITEMS} transaksi sekali catat.`);

    const items = rawItems.map(parseItem);
    if (items.some((i) => i === null)) return bad("Ada data transaksi yang tidak lengkap atau tidak valid.");
    const valid = items as BatchItem[];

    const bankIds = [...new Set(valid.map((i) => i.bankId))];
    const banks = await prisma.bank.count({ where: { id: { in: bankIds } } });
    if (banks !== bankIds.length) return bad("Akun bank tidak ditemukan. Muat ulang halaman.", 404);

    // Resolve tiap kategori sekali saja
    const resolved = new Map<string, { rootId: string; subId: string | null }>();
    for (const item of valid) {
      const key = `${item.type}|${item.categoryId}`;
      if (!resolved.has(key)) resolved.set(key, await resolveCategory(item.categoryId, item.type));
    }

    const created = await prisma.$transaction(
      valid.map((item) => {
        const { rootId, subId } = resolved.get(`${item.type}|${item.categoryId}`)!;
        return prisma.transaction.create({
          data: {
            type: item.type,
            categoryId: rootId,
            subCategoryId: subId,
            amount: item.amount,
            date: new Date(item.date),
            description: item.description ?? "",
            bankId: item.bankId,
            reimbursable: item.type === "expense" && item.reimbursable === true,
          },
          select: { id: true },
        });
      })
    );

    return NextResponse.json({
      status: "success",
      message: `${created.length} transaksi berhasil dicatat`,
      data: { created: created.length },
    });
  } catch (error: unknown) {
    const catErr = categoryErrorResponse(error);
    if (catErr) return catErr;
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ status: "error", message }, { status: 500 });
  }
}
