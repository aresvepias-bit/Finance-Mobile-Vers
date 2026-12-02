// Parser PDF "Riwayat transaksi" dari aplikasi Gojek (server only).
// PDF berisi tabel: Tanggal | No. transaksi | Layanan | Dari | Tujuan | Metode bayar | Total dibayar.
// Teks dibaca beserta posisinya, lalu dikelompokkan per kolom (posisi x judul kolom)
// dan per baris (posisi y tanggal), sehingga alamat yang terpotong beberapa baris tetap utuh.
import { getDocumentProxy } from "unpdf";

export interface GojekRow {
  ref: string; // no. transaksi Gojek, unik
  date: string; // YYYY-MM-DD
  time: string; // HH:mm (24 jam)
  service: string; // mis. "GoRide CEPAAAT", "GoTransit", "GoFood"
  from: string; // nama tempat asal / resto
  to: string; // nama tempat tujuan
  payment: string; // mis. "GoPay Tabungan"
  amount: number;
}

export interface GojekParseResult {
  rows: GojekRow[];
  period: string | null; // teks periode dari PDF
  statedTotal: number | null; // "Total transaksi" dari PDF, untuk dicocokkan
}

interface Item {
  str: string;
  x: number;
  y: number;
}

const COLUMNS = ["date", "ref", "service", "from", "to", "payment", "amount"] as const;
type Column = (typeof COLUMNS)[number];
const HEADER_LABELS: Record<Column, RegExp> = {
  date: /^tanggal$/i,
  ref: /^no\.?\s*transaksi$/i,
  service: /^layanan$/i,
  from: /^dari$/i,
  to: /^tujuan$/i,
  payment: /^metode/i,
  amount: /^total dibayar$/i,
};

const parseRupiah = (s: string) => {
  const m = s.match(/Rp\s*([\d.]+)/i);
  return m ? Number(m[1].replace(/\./g, "")) : null;
};

function to24h(time: string) {
  const m = time.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?/i);
  if (!m) return "";
  let h = Number(m[1]);
  const ap = m[3]?.toUpperCase();
  if (ap === "PM" && h < 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

export async function parseGojekPdf(data: Uint8Array): Promise<GojekParseResult> {
  const pdf = await getDocumentProxy(data);
  const rows: GojekRow[] = [];
  let period: string | null = null;
  let statedTotal: number | null = null;
  let headerX: Record<Column, number> | null = null;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const raw of content.items as { str?: string; transform?: number[] }[]) {
      const str = (raw.str || "").trim();
      if (!str || !raw.transform) continue;
      items.push({ str, x: raw.transform[4], y: raw.transform[5] });
    }

    // Info ringkasan di halaman pertama
    if (p === 1) {
      const periodIdx = items.findIndex((i) => /^periode transaksi/i.test(i.str));
      if (periodIdx >= 0 && items[periodIdx + 1]) period = items[periodIdx + 1].str;
      const totalIdx = items.findIndex((i) => /^total transaksi/i.test(i.str));
      if (totalIdx >= 0 && items[totalIdx + 1]) statedTotal = parseRupiah(items[totalIdx + 1].str);
    }

    // Posisi kolom dari judul tabel (halaman lanjutan memakai posisi halaman sebelumnya bila judul tidak ada)
    const found: Partial<Record<Column, Item>> = {};
    for (const col of COLUMNS) {
      const h = items.find((i) => HEADER_LABELS[col].test(i.str));
      if (h) found[col] = h;
    }
    if (COLUMNS.every((c) => found[c])) {
      headerX = Object.fromEntries(COLUMNS.map((c) => [c, found[c]!.x])) as Record<Column, number>;
    }
    if (!headerX) continue;
    const hx = headerX;
    const headerY = found.date?.y ?? Infinity;

    const columnOf = (x: number): Column => {
      let col: Column = "date";
      for (const c of COLUMNS) if (x >= hx[c] - 3) col = c;
      return col;
    };

    // Awal tiap baris = tanggal dd/mm/yyyy di kolom Tanggal
    const anchors = items
      .filter((i) => columnOf(i.x) === "date" && /^\d{2}\/\d{2}\/\d{4}$/.test(i.str) && i.y < headerY)
      .sort((a, b) => b.y - a.y);

    anchors.forEach((anchor, idx) => {
      const top = anchor.y + 3;
      const bottom = idx + 1 < anchors.length ? anchors[idx + 1].y + 3 : -Infinity;
      const cells: Record<Column, Item[]> = { date: [], ref: [], service: [], from: [], to: [], payment: [], amount: [] };
      for (const it of items) {
        if (it.y > top || it.y <= bottom) continue;
        cells[columnOf(it.x)].push(it);
      }
      for (const c of COLUMNS) cells[c].sort((a, b) => b.y - a.y);

      const [d, m, y] = anchor.str.split("/");
      const amount = parseRupiah(cells.amount.map((i) => i.str).join(" "));
      const ref = cells.ref.map((i) => i.str).join("").replace(/\s+/g, "");
      if (!ref || amount === null) return;

      rows.push({
        ref,
        date: `${y}-${m}-${d}`,
        time: to24h(cells.date.slice(1).map((i) => i.str).join(" ")),
        service: cells.service.map((i) => i.str).join(" "),
        from: cells.from[0]?.str || "",
        to: cells.to[0]?.str || "",
        payment: cells.payment.map((i) => i.str).join(" "),
        amount,
      });
    });
  }

  // Urut dari yang paling lama
  rows.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { rows, period, statedTotal };
}
