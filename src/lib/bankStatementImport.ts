// Parser PDF e-statement rekening (server only). Saat ini: Bank Neo Commerce (Tabungan Now / Laporan Terpadu).
// Tabel: Tanggal | Deskripsi Transaksi | Mutasi (IDR) | Saldo (IDR). Teks dibaca beserta posisinya;
// tiap baris transaksi diawali tanggal di kolom Tanggal, nominal diambil dari kolom Mutasi dan Saldo
// pada ketinggian yang sama. Saldo dipakai untuk cek silang: saldo sebelumnya + mutasi = saldo baris itu.
import { getDocumentProxy } from "unpdf";

export type StatementRowKind = "interest" | "fee" | "tax" | "credit" | "debit";

export interface StatementRow {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // + masuk, - keluar
  balance: number | null;
  kind: StatementRowKind;
  seq: number; // urutan baris dengan jenis sama di tanggal yang sama (untuk no. referensi unik)
}

export interface StatementParseResult {
  bank: string | null;
  product: string | null;
  accountNo: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  opening: number | null;
  rows: StatementRow[];
  /** Jumlah baris yang saldonya tidak cocok dengan saldo sebelumnya + mutasi */
  balanceMismatches: number;
}

export class StatementPasswordError extends Error {
  constructor(public needsPassword: boolean) {
    super(needsPassword ? "PDF ini dikunci password. Isi password e-statement." : "Password PDF salah.");
  }
}

interface Item {
  str: string;
  x: number;
  y: number;
}

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const MONEY = /^-?\d{1,3}(\.\d{3})*,\d{2}$/;

export const parseIdr = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
const toYmd = (s: string) => {
  const m = s.match(DATE);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

export function classify(description: string, amount: number): StatementRowKind {
  if (/interest|bunga/i.test(description)) return amount < 0 ? "tax" : "interest";
  if (/\btax\b|pajak/i.test(description)) return "tax";
  if (/^fee\b|biaya|admin/i.test(description)) return "fee";
  return amount >= 0 ? "credit" : "debit";
}

/** Saldo dibulatkan ke sen supaya pembandingan tidak terganggu pecahan float. */
const cents = (v: number) => Math.round(v * 100);

export async function parseBankStatementPdf(data: Uint8Array, password?: string): Promise<StatementParseResult> {
  let pdf;
  try {
    pdf = await getDocumentProxy(data, password ? { password } : {});
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === "PasswordException") throw new StatementPasswordError(err.code === 1);
    throw e;
  }

  const result: StatementParseResult = {
    bank: null,
    product: null,
    accountNo: null,
    periodStart: null,
    periodEnd: null,
    opening: null,
    rows: [],
    balanceMismatches: 0,
  };

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const raw of content.items as { str?: string; transform?: number[] }[]) {
      const str = (raw.str || "").trim();
      if (!str || !raw.transform) continue;
      items.push({ str, x: raw.transform[4], y: raw.transform[5] });
    }

    if (!result.bank && items.some((i) => /bank neo commerce|bankneo/i.test(i.str))) result.bank = "Bank Neo Commerce";
    if (!result.periodStart) {
      const period = items.find((i) => /^\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}\/\d{2}\/\d{4}$/.test(i.str));
      if (period) {
        const [a, b] = period.str.split("-").map((s) => s.trim());
        result.periodStart = toYmd(a);
        result.periodEnd = toYmd(b);
      }
    }

    // Kolom dari judul tabel di halaman ini
    const mutHead = items.find((i) => /^mutation\b|^mutasi\b/i.test(i.str));
    const balHead = items.find((i) => /^balance\b|^saldo \(idr\)/i.test(i.str));
    const descHead = items.find((i) => /^transaction description$|^deskripsi transaksi$/i.test(i.str));
    const dateHead = items.find((i) => /^date$|^tanggal$/i.test(i.str));
    if (!mutHead || !balHead || !descHead || !dateHead) continue;

    // Nama produk & no. rekening: dua baris di atas judul tabel, rata kiri
    if (!result.accountNo) {
      const above = items.filter((i) => i.y > dateHead.y && i.x < descHead.x).sort((a, b) => a.y - b.y);
      const acct = above.find((i) => /^\d{8,20}$/.test(i.str));
      if (acct) {
        result.accountNo = acct.str;
        result.product = above.find((i) => i.y > acct.y && !/^\d+$/.test(i.str))?.str ?? null;
      }
    }

    const headY = Math.min(mutHead.y, dateHead.y);
    const inCol = (i: Item, x: number) => Math.abs(i.x - x) < 40;
    const dates = items.filter((i) => i.y < headY && i.x < descHead.x - 10 && DATE.test(i.str)).sort((a, b) => b.y - a.y);

    dates.forEach((d, idx) => {
      const nextY = dates[idx + 1]?.y ?? -Infinity;
      const sameLine = (i: Item) => Math.abs(i.y - d.y) < 3;
      const mut = items.find((i) => sameLine(i) && inCol(i, mutHead.x) && MONEY.test(i.str));
      const bal = items.find((i) => sameLine(i) && inCol(i, balHead.x) && MONEY.test(i.str));
      // Deskripsi: baris pertama (bahasa Inggris) + lanjutannya sampai sebelum baris berikutnya.
      // Baris terakhir (terjemahan Indonesia, mis. "BUNGA Tabungan") ikut ditampilkan untuk konteks.
      const descParts = items
        .filter((i) => i.x >= descHead.x - 5 && i.x < mutHead.x - 10 && i.y <= d.y + 2 && i.y > nextY + 2)
        .sort((a, b) => b.y - a.y)
        .map((i) => i.str);
      const description = descParts.join(" ").replace(/\s+/g, " ").trim();
      const date = toYmd(d.str)!;

      if (!mut) {
        // Saldo awal (tanpa mutasi)
        if (bal && /opening|saldo awal/i.test(description) && result.opening == null) result.opening = parseIdr(bal.str);
        return;
      }
      const amount = parseIdr(mut.str);
      result.rows.push({ date, description, amount, balance: bal ? parseIdr(bal.str) : null, kind: classify(description, amount), seq: 0 });
    });
  }

  // Cek silang saldo berjalan
  let running = result.opening;
  for (const r of result.rows) {
    if (running != null && r.balance != null && cents(running + r.amount) !== cents(r.balance)) result.balanceMismatches++;
    running = r.balance ?? (running != null ? running + r.amount : null);
  }

  // Urutan per tanggal per jenis (bunga biasanya 1x sehari, tapi jaga-jaga)
  const counter = new Map<string, number>();
  for (const r of result.rows) {
    const key = `${r.date}:${r.kind}`;
    const n = (counter.get(key) || 0) + 1;
    counter.set(key, n);
    r.seq = n;
  }
  return result;
}

/** No. referensi unik per baris bunga, supaya impor ulang file yang sama tidak membuat transaksi ganda. */
export const statementRef = (accountNo: string, r: Pick<StatementRow, "date" | "kind" | "seq">) => `estmt:${accountNo}:${r.date}:${r.kind}:${r.seq}`;
