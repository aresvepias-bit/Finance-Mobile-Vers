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
