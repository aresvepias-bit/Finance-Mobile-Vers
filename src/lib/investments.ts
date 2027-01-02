// Perhitungan portofolio saham & kripto (dipakai server dan klien).
// Metode harga rata-rata tertimbang (average cost), sama seperti yang dipakai broker di Indonesia:
// beli menambah modal (termasuk fee), jual mengurangi modal sebesar harga rata-rata x jumlah terjual.

export type InvestmentKind = "stock" | "crypto";
export type TradeSide = "buy" | "sell" | "dividend";

export const LOT_SIZE = 100; // 1 lot saham IDX = 100 lembar

/** Fee default (persen dari nilai transaksi); bisa diubah per transaksi di form. */
export const DEFAULT_FEE_PCT: Record<InvestmentKind, { buy: number; sell: number }> = {
  stock: { buy: 0.15, sell: 0.25 },
  crypto: { buy: 0, sell: 0 },
};

/** Harga dianggap basi setelah 15 menit; ambil ulang dari sumber. */
export const PRICE_TTL_MS = 15 * 60 * 1000;

export interface InvestmentTradeRecord {
  id: string;
  side: TradeSide;
  date: string; // YYYY-MM-DD
  quantity: number; // unit dasar: lembar / koin
  price: number;
  fee: number;
  broker: string | null;
  note: string | null;
  bank_id: string | null;
  bank_name: string | null;
  transaction_id: string | null;
  created_at: string;
}

export interface InvestmentAssetRecord {
  id: string;
  kind: InvestmentKind;
  symbol: string;
  name: string | null;
  price_source: "auto" | "manual";
  manual_price: number | null;
  last_price: number | null;
  prev_close: number | null;
  last_price_source: string | null;
  last_price_at: string | null;
  trades: InvestmentTradeRecord[];
  alerts: PriceAlertRecord[];
}

export type AlertType = "price_below" | "price_above" | "day_move" | "pl_below" | "pl_above";

export interface PriceAlertRecord {
  id: string;
  type: AlertType;
  value: number; // harga (Rp) untuk price_*, persen untuk day_move / pl_*
  active: boolean;
}

export interface InvestmentPlanRecord {
  id: string;
  kind: InvestmentKind;
  symbol: string;
  amount: number; // anggaran per pembelian (Rp)
  day_of_month: number;
  next_due: string; // YYYY-MM-DD
  bank_id: string | null;
  bank_name: string | null;
  broker: string | null;
  active: boolean;
}

export interface Position {
  quantity: number;
  cost: number; // modal sisa (termasuk fee beli)
  avgPrice: number;
  realized: number; // untung/rugi dari penjualan, setelah fee
  dividends: number;
  invested: number; // total uang keluar untuk beli (termasuk fee)
}

const EPS = 1e-9;

export function sortTrades<T extends { date: string; created_at?: string }>(trades: T[]): T[] {
  return [...trades].sort((a, b) => a.date.localeCompare(b.date) || (a.created_at || "").localeCompare(b.created_at || ""));
}

/**
 * Hitung posisi dari urutan transaksi. Melempar error bila ada penjualan
 * melebihi jumlah yang dipegang pada saat itu.
 */
export function computePosition(trades: Pick<InvestmentTradeRecord, "side" | "date" | "quantity" | "price" | "fee" | "created_at">[]): Position {
  let quantity = 0;
  let cost = 0;
  let realized = 0;
  let dividends = 0;
  let invested = 0;
  for (const t of sortTrades(trades)) {
    const q = Number(t.quantity) || 0;
    const p = Number(t.price) || 0;
    const fee = Number(t.fee) || 0;
    if (t.side === "buy") {
      cost += q * p + fee;
      invested += q * p + fee;
      quantity += q;
    } else if (t.side === "sell") {
      if (q > quantity + EPS) throw new Error(`Jumlah jual (${q}) melebihi jumlah yang dimiliki (${quantity}) pada ${t.date}.`);
      const avg = quantity > 0 ? cost / quantity : 0;
      const costOut = avg * q;
      realized += q * p - fee - costOut;
      cost -= costOut;
      quantity -= q;
      if (quantity < EPS) {
        quantity = 0;
        cost = 0;
      }
    } else if (t.side === "dividend") {
      dividends += q * p - fee;
    }
  }
  return { quantity, cost, avgPrice: quantity > 0 ? cost / quantity : 0, realized, dividends, invested };
}

export interface Holding extends Position {
  asset: InvestmentAssetRecord;
  price: number | null; // harga yang dipakai untuk nilai pasar
  priceOrigin: "manual" | "live" | "stale" | "none";
  value: number; // nilai pasar (pakai modal bila harga belum ada)
  unrealized: number;
  unrealizedPct: number | null;
  dayChange: number | null;
  dayChangePct: number | null;
}

export function currentPrice(asset: InvestmentAssetRecord, now = Date.now()): { price: number | null; origin: Holding["priceOrigin"] } {
  if (asset.price_source === "manual" && asset.manual_price != null) return { price: asset.manual_price, origin: "manual" };
  if (asset.last_price != null) {
    const age = asset.last_price_at ? now - new Date(asset.last_price_at).getTime() : Infinity;
    return { price: asset.last_price, origin: age <= PRICE_TTL_MS * 4 ? "live" : "stale" };
  }
  if (asset.manual_price != null) return { price: asset.manual_price, origin: "manual" };
  return { price: null, origin: "none" };
}

export function buildHolding(asset: InvestmentAssetRecord, now = Date.now()): Holding {
  const pos = computePosition(asset.trades);
  const { price, origin } = currentPrice(asset, now);
  const value = price != null ? pos.quantity * price : pos.cost;
  const unrealized = price != null ? value - pos.cost : 0;
  const unrealizedPct = price != null && pos.cost > 0 ? (unrealized / pos.cost) * 100 : null;
  const live = origin === "live" && asset.prev_close != null && asset.prev_close > 0 && price != null;
  const dayChange = live ? (price! - asset.prev_close!) * pos.quantity : null;
  const dayChangePct = live ? ((price! - asset.prev_close!) / asset.prev_close!) * 100 : null;
  return { ...pos, asset, price, priceOrigin: origin, value, unrealized, unrealizedPct, dayChange, dayChangePct };
}

export interface PortfolioTotals {
  value: number;
  cost: number;
  unrealized: number;
  unrealizedPct: number | null;
  realized: number;
  dividends: number;
  dayChange: number | null;
  count: number; // aset yang masih dipegang
}

export function summarize(holdings: Holding[]): PortfolioTotals {
  const held = holdings.filter((h) => h.quantity > 0);
  const value = held.reduce((s, h) => s + h.value, 0);
  const cost = held.reduce((s, h) => s + h.cost, 0);
  const unrealized = held.reduce((s, h) => s + h.unrealized, 0);
  const withDay = held.filter((h) => h.dayChange != null);
  return {
    value,
    cost,
    unrealized,
    unrealizedPct: cost > 0 ? (unrealized / cost) * 100 : null,
    realized: holdings.reduce((s, h) => s + h.realized, 0),
    dividends: holdings.reduce((s, h) => s + h.dividends, 0),
    dayChange: withDay.length ? withDay.reduce((s, h) => s + (h.dayChange || 0), 0) : null,
    count: held.length,
  };
}

/** Nilai pasar seluruh saham & kripto (untuk kekayaan bersih di dashboard). */
export function investmentMarketValue(assets: InvestmentAssetRecord[]): number {
  let total = 0;
  for (const a of assets) {
    try {
      total += buildHolding(a).value;
    } catch {
      // data tidak konsisten (jual > beli) diabaikan supaya dashboard tetap tampil
    }
  }
  return total;
}

export function normalizeSymbol(kind: InvestmentKind, raw: string): string {
  const s = raw.trim().toUpperCase().replace(/\s+/g, "");
  return kind === "stock" ? s.replace(/\.JK$/, "") : s.replace(/(IDR|\/IDR|_IDR)$/, "");
}

export function isValidSymbol(kind: InvestmentKind, symbol: string): boolean {
  return kind === "stock" ? /^[A-Z]{4}$/.test(symbol) : /^[A-Z0-9]{2,10}$/.test(symbol);
}

/** Tampilkan jumlah: saham dalam lot (+ sisa lembar), kripto dalam koin. */
export function formatQuantity(kind: InvestmentKind, quantity: number): string {
  if (kind === "stock") {
    const lots = Math.floor(quantity / LOT_SIZE + EPS);
    const rest = Math.round(quantity - lots * LOT_SIZE);
    const lotText = `${new Intl.NumberFormat("id-ID").format(lots)} lot`;
    return rest > 0 ? `${lotText} + ${rest} lembar` : lotText;
  }
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 8 }).format(quantity);
}

/** Harga per unit: kripto murah bisa berdesimal. */
export function formatUnitPrice(price: number): string {
  const digits = price >= 1000 ? 0 : price >= 1 ? 2 : 8;
  return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(price)}`;
}

// ---------- Beli rutin (DCA) ----------

const pad = (n: number) => String(n).padStart(2, "0");
const ymdLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Tanggal beli rutin berikutnya mulai dari hari ini (tanggal 1-28 supaya selalu ada tiap bulan). */
export function firstDueDate(dayOfMonth: number, today = new Date()): string {
  const thisMonth = new Date(today.getFullYear(), today.getMonth(), dayOfMonth);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return ymdLocal(thisMonth >= start ? thisMonth : new Date(today.getFullYear(), today.getMonth() + 1, dayOfMonth));
}

/** Maju satu bulan dari jadwal sekarang. */
export function advanceDueDate(nextDue: string, dayOfMonth: number): string {
  const [y, m] = nextDue.split("-").map(Number);
  return ymdLocal(new Date(y, m, dayOfMonth)); // m sudah 1-based, jadi ini bulan berikutnya
}

/** Selisih hari dari hari ini ke jadwal (minus = terlewat). */
export function daysToDue(nextDue: string, today = new Date()): number {
  const [y, m, d] = nextDue.split("-").map(Number);
  const due = new Date(y, m - 1, d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - start.getTime()) / 86_400_000);
}

export interface PlanOrder {
  quantity: number; // unit dasar (lembar / koin)
  gross: number;
  fee: number;
  total: number;
  /** Anggaran tidak cukup untuk 1 lot */
  tooSmall: boolean;
}

/**
 * Hitung jumlah yang dibeli dari anggaran dan harga: saham dibulatkan ke bawah per lot,
 * kripto boleh pecahan (8 desimal). Fee default ikut dihitung supaya total tidak lewat anggaran.
 */
export function planOrder(kind: InvestmentKind, amount: number, price: number): PlanOrder {
  const feePct = DEFAULT_FEE_PCT[kind].buy / 100;
  if (!(price > 0) || !(amount > 0)) return { quantity: 0, gross: 0, fee: 0, total: 0, tooSmall: true };
  let quantity: number;
  if (kind === "stock") {
    const lots = Math.floor(amount / (price * LOT_SIZE * (1 + feePct)) + EPS);
    quantity = lots * LOT_SIZE;
  } else {
    quantity = Math.floor((amount / (price * (1 + feePct))) * 1e8) / 1e8;
  }
  const gross = quantity * price;
  const fee = Math.round(gross * feePct);
  return { quantity, gross, fee, total: gross + fee, tooSmall: quantity <= 0 };
}

// ---------- Alert harga ----------

export const ALERT_LABEL: Record<AlertType, string> = {
  price_below: "Harga turun ke",
  price_above: "Harga naik ke",
  day_move: "Gerak harian minimal",
  pl_below: "Rugi dari modal minimal",
  pl_above: "Untung dari modal minimal",
};

export const isPriceAlert = (t: AlertType) => t === "price_below" || t === "price_above";

export interface AlertCheck {
  triggered: boolean;
  /** Judul singkat saat terpenuhi, misal "BBCA di bawah Rp 6.000" */
  headline: string;
  /** Kalimat kondisi sekarang, untuk isi notifikasi dan daftar alert */
  message: string;
  tone: "success" | "warning" | "info";
}

const pctAbs = (v: number) => `${Math.abs(v).toFixed(1).replace(".", ",")}%`;

/**
 * Cek satu alert terhadap posisi sekarang. Hanya pakai harga terbaru (bukan harga lama),
 * supaya notifikasi tidak muncul dari data basi. Alert untung/rugi butuh aset yang masih dipegang.
 */
export function checkAlert(alert: PriceAlertRecord, h: Holding, dayWord = "hari ini"): AlertCheck {
  const sym = h.asset.symbol;
  const wait = (message: string): AlertCheck => ({ triggered: false, headline: "", message, tone: "info" });
  const hit = (headline: string, message: string, tone: AlertCheck["tone"]): AlertCheck => ({ triggered: true, headline, message, tone });
  if (!alert.active) return wait("");
  const fresh = h.priceOrigin === "live" || h.priceOrigin === "manual";
  if (!fresh || h.price == null) return wait("Menunggu harga terbaru");
  const price = formatUnitPrice(h.price);
  const target = formatUnitPrice(alert.value);
  switch (alert.type) {
    case "price_below":
      return h.price <= alert.value ? hit(`${sym} di bawah ${target}`, `Harga ${price}, target ${target}`, "warning") : wait(`Harga ${price}`);
    case "price_above":
      return h.price >= alert.value ? hit(`${sym} di atas ${target}`, `Harga ${price}, target ${target}`, "success") : wait(`Harga ${price}`);
    case "day_move": {
      if (h.dayChangePct == null) return wait("Belum ada harga pembanding");
      const down = h.dayChangePct < 0;
      const text = `${down ? "Turun" : "Naik"} ${pctAbs(h.dayChangePct)} ${dayWord}`;
      return Math.abs(h.dayChangePct) >= alert.value ? hit(`${sym} ${text.toLowerCase()}`, `${text}, harga ${price}`, down ? "warning" : "success") : wait(text);
    }
    case "pl_below":
    case "pl_above": {
      if (h.quantity <= 0 || h.unrealizedPct == null) return wait("Aset tidak sedang dipegang");
      const loss = h.unrealizedPct < 0;
      const text = `${loss ? "Rugi" : "Untung"} ${pctAbs(h.unrealizedPct)} dari modal`;
      const met = alert.type === "pl_below" ? h.unrealizedPct <= -alert.value : h.unrealizedPct >= alert.value;
      return met ? hit(`${sym} ${text.toLowerCase()}`, `${text}, harga ${price}`, alert.type === "pl_below" ? "warning" : "success") : wait(text);
    }
  }
}

/** Total dividen per tahun (terbaru dulu). */
export function dividendsByYear(assets: InvestmentAssetRecord[]): { year: string; total: number }[] {
  const map = new Map<string, number>();
  for (const a of assets)
    for (const t of a.trades)
      if (t.side === "dividend") map.set(t.date.slice(0, 4), (map.get(t.date.slice(0, 4)) || 0) + t.quantity * t.price - t.fee);
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, total]) => ({ year, total }));
}
