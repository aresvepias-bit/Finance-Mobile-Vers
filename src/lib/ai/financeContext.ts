// Ringkasan data keuangan yang dikirim ke Gemini.
// Sesuai pilihan privasi "ringkasan saja": total per bulan/kategori/rekening, keterangan transaksi
// yang digabung (tanpa tanggal per transaksi), budget, cicilan, dan langganan.
// TIDAK dikirim: nomor rekening, email, username, id internal.

import { prisma } from "@/lib/db";
import { computeBudgetUsage } from "@/lib/budgets";
import { isReimburseTransaction, SYSTEM_CATEGORY_NAMES } from "@/lib/categories";
import { computeInstallment } from "@/lib/installments";
import { listInstallments } from "@/lib/installmentServer";
import { computeReimburseCoverage } from "@/lib/reimburse";

const MONTHS_BACK = 3; // bulan terpilih + 2 bulan sebelumnya
const MAX_DESC_ROWS = 200;

export function isValidMonth(m: unknown): m is string {
  return typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
}

function shift(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
}

const round = (n: number) => Math.round(n);

export async function buildFinanceContext({ month, wallet }: { month: string; wallet: string }) {
  const months = Array.from({ length: MONTHS_BACK }, (_, i) => shift(month, -i)); // terbaru dulu
  const oldest = months[months.length - 1];
  const [oy, om] = oldest.split("-").map(Number);
  const [ny, nm] = month.split("-").map(Number);
  const from = new Date(Date.UTC(oy, om - 1, 1));
  const to = new Date(Date.UTC(ny, nm, 0));

  const allBanks = await prisma.bank.findMany({ orderBy: { name: "asc" } });
  const banks = wallet === "all" ? allBanks : allBanks.filter((b) => (b.walletName || "Pribadi") === wallet);
  const bankIds = new Set(banks.map((b) => b.id));
  const bankName = new Map(allBanks.map((b) => [b.id, b.name]));

  const [aggregates, txRows, categories, budgets, installments, subscriptions, limitRow] = await Promise.all([
    prisma.transaction.groupBy({ by: ["bankId", "type"], _sum: { amount: true } }),
    prisma.transaction.findMany({
      where: { date: { gte: from, lte: to }, bankId: { in: [...bankIds] } },
      include: { category: true, subCategory: true },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.category.findMany({ select: { id: true, name: true, type: true, parentId: true } }),
    prisma.budget.findMany({ where: { month } }),
    listInstallments(),
    prisma.subscription.findMany({ where: { status: "active", bankId: { in: [...bankIds] } }, orderBy: { dueDate: "asc" } }),
    prisma.appSetting.findUnique({ where: { key: "reimburseLimit" } }),
  ]);

  // Saldo rekening terkini
  const mod: Record<string, number> = {};
  for (const a of aggregates) {
    const sum = Number(a._sum.amount) || 0;
    mod[a.bankId] = (mod[a.bankId] || 0) + (a.type === "income" ? sum : a.type === "expense" ? -sum : 0);
  }
  const rekening = banks.map((b) => ({
    nama: b.name,
    jenis: b.accountType,
    dompet: b.walletName || "Pribadi",
    saldo: round((Number(b.initialBalance) || 0) + (mod[b.id] || 0)),
  }));

  const txs = txRows.map((t) => ({
    id: t.id,
    type: t.type,
    date: t.date.toISOString().split("T")[0],
    amount: Number(t.amount),
    description: (t.description || "").trim(),
    categoryId: t.categoryId,
    subCategoryId: t.subCategoryId,
    categoryName: t.category.name,
    subCategoryName: t.subCategory?.name ?? null,
    bankId: t.bankId,
    reimbursable: t.reimbursable,
  }));
  const isTransfer = (t: (typeof txs)[number]) => SYSTEM_CATEGORY_NAMES.includes(t.categoryName);

  // Ringkasan per bulan
  const perBulan = months.map((m) => {
    let pemasukan = 0;
    let reimburse = 0;
    let pengeluaran = 0;
    let biayaKantor = 0;
    const cat = new Map<string, { total: number; jumlah: number; sub: Map<string, number> }>();
    const harian = new Map<string, number>();
    for (const t of txs) {
      if (t.date.slice(0, 7) !== m || isTransfer(t)) continue;
      if (isReimburseTransaction(t)) reimburse += t.amount;
      else if (t.type === "income") pemasukan += t.amount;
      else if (t.type === "expense") {
        pengeluaran += t.amount;
        if (t.reimbursable) biayaKantor += t.amount;
        const c = cat.get(t.categoryName) ?? { total: 0, jumlah: 0, sub: new Map() };
        c.total += t.amount;
        c.jumlah++;
        const s = t.subCategoryName || "Umum";
        c.sub.set(s, (c.sub.get(s) || 0) + t.amount);
        cat.set(t.categoryName, c);
        if (m === month) harian.set(t.date, (harian.get(t.date) || 0) + t.amount);
      }
    }
    const arusKas = pemasukan + reimburse - pengeluaran;
    return {
      bulan: monthLabel(m),
      pemasukan: round(pemasukan),
      reimburseKantorDiterima: round(reimburse),
      pengeluaran: round(pengeluaran),
      biayaKerjaDitandaiKantor: round(biayaKantor),
      arusKas: round(arusKas),
      rasioMenabungPersen: pemasukan > 0 ? Math.round((arusKas / pemasukan) * 100) : null,
      pengeluaranPerKategori: [...cat.entries()]
        .sort((a, b) => b[1].total - a[1].total)
        .map(([nama, c]) => ({
          kategori: nama,
          total: round(c.total),
          jumlahTransaksi: c.jumlah,
          sub: [...c.sub.entries()].sort((a, b) => b[1] - a[1]).map(([s, v]) => ({ nama: s, total: round(v) })),
        })),
      ...(m === month
        ? {
            pengeluaranHarian: [...harian.entries()]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([tanggal, total]) => ({ tanggal, total: round(total) })),
          }
        : {}),
    };
  });

  // Keterangan transaksi yang digabung (untuk pertanyaan seperti "berapa total Gojek bulan lalu")
  const desc = new Map<string, { bulan: string; jenis: string; kategori: string; keterangan: string; jumlah: number; total: number; kantor: number; rekening: Set<string> }>();
  for (const t of txs) {
    if (isTransfer(t)) continue;
    const ket = t.description || t.subCategoryName || "(tanpa keterangan)";
    const key = `${t.date.slice(0, 7)}|${t.type}|${t.categoryName}|${ket.toLowerCase()}`;
    const d = desc.get(key) ?? {
      bulan: monthLabel(t.date.slice(0, 7)),
      jenis: isReimburseTransaction(t) ? "reimburse" : t.type,
      kategori: t.subCategoryName ? `${t.categoryName} › ${t.subCategoryName}` : t.categoryName,
      keterangan: ket.slice(0, 80),
      jumlah: 0,
      total: 0,
      kantor: 0,
      rekening: new Set<string>(),
    };
    d.jumlah++;
    d.total += t.amount;
    if (t.reimbursable) d.kantor += t.amount;
    d.rekening.add(bankName.get(t.bankId) || "?");
    desc.set(key, d);
  }
  const keteranganTransaksi = [...desc.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, MAX_DESC_ROWS)
    .map((d) => ({
      bulan: d.bulan,
      jenis: d.jenis,
      kategori: d.kategori,
      keterangan: d.keterangan,
      jumlah: d.jumlah,
      total: round(d.total),
      ...(d.kantor > 0 ? { ditanggungKantor: round(d.kantor) } : {}),
      rekening: [...d.rekening].join(", "),
    }));

  // Budget bulan terpilih
  const usage = computeBudgetUsage(
    budgets.map((b) => ({ id: b.id, month: b.month, categoryId: b.categoryId, limit: Number(b.limit) })),
    txs,
    categories,
    month
  );
  const budget = usage.groups.flatMap((g) =>
    g.lines.map((l) => ({
      kategori: l.isRootLine ? g.rootName : `${g.rootName} › ${l.name}`,
      limit: round(l.limit),
      terpakai: round(l.spent),
    }))
  );

  // Cicilan & langganan
  const cicilan = installments
    .filter((i) => wallet === "all" || bankIds.has(i.bank_id))
    .map((i) => {
      const c = computeInstallment(i);
      return {
        nama: i.name,
        pemberiPinjaman: i.lender || undefined,
        cicilanPerBulan: round(c.monthly),
        sudahDibayar: `${c.paidCount}/${i.tenor_months}`,
        sisaHutang: round(c.remainingDebt),
        lunas: c.isPaidOff,
        jatuhTempoBerikut: c.nextDueDate ? c.nextDueDate.toISOString().split("T")[0] : null,
        terlambat: c.overdueCount,
        autodebet: !!i.auto_debit_from,
      };
    });
  const langganan = subscriptions.map((s) => ({
    nama: s.name,
    nominal: round(Number(s.amount)),
    siklus: s.billingCycle === "yearly" ? "tahunan" : "bulanan",
    tanggalJatuhTempo: s.dueDate.toISOString().split("T")[0],
  }));

  const limit = typeof limitRow?.value === "number" ? limitRow.value : null;
  const cover = computeReimburseCoverage(txs, limit).months[month];

  return {
    hariIni: new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    mataUang: "IDR (Rupiah)",
    dompet: wallet === "all" ? "Semua dompet" : wallet,
    bulanFokus: monthLabel(month),
    aturanHitung:
      "Transfer antar rekening sendiri tidak dihitung. Reimburse kantor = penggantian biaya dari kantor, bukan penghasilan, tapi ikut arus kas. Biaya kerja yang ditandai kantor ditanggung sampai limit reimburse bulanan; lewat limit jadi tanggungan pribadi.",
    rekening,
    perBulan,
    keteranganTransaksi,
    budgetBulanFokus: budget,
    reimburseBulanFokus: cover
      ? {
          limit: round(cover.limit),
          sumberLimit: cover.limitSource === "setting" ? "diatur user" : "mengikuti reimburse yang diterima",
          biayaKerja: round(cover.cost),
          ditanggungKantor: round(cover.covered),
          jadiPribadi: round(cover.personal),
          sisaLimit: round(cover.remaining),
        }
      : null,
    cicilan,
    langganan,
  };
}
