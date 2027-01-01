// Ambil harga terkini dari sumber publik gratis (hanya dipanggil dari server).
// Saham IDX: Yahoo Finance (kode .JK, API tidak resmi). Kripto: Indodax (IDR), cadangan CoinGecko.
import type { InvestmentKind } from "./investments";

export interface Quote {
  price: number;
  prevClose: number | null;
  name: string | null;
  source: "yahoo" | "indodax" | "coingecko";
}

const TIMEOUT_MS = 8000;
const UA = "Mozilla/5.0 (compatible; SmartWallet/1.0)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- respons JSON pihak ketiga, dibaca defensif
type Json = any;

async function getJson(url: string): Promise<Json> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

export async function quoteStock(symbol: string): Promise<Quote> {
  const data = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}.JK?range=1d&interval=1d`);
  const meta = data?.chart?.result?.[0]?.meta;
  const price = num(meta?.regularMarketPrice);
  if (!meta || price == null) throw new Error(`Kode saham ${symbol} tidak ditemukan di Yahoo Finance`);
  return { price, prevClose: num(meta.chartPreviousClose ?? meta.previousClose), name: meta.longName || meta.shortName || null, source: "yahoo" };
}

// Ringkasan Indodax berisi semua pasangan IDR sekaligus; cukup satu permintaan per penyegaran.
let indodaxCache: { at: number; data: Json } | null = null;
async function indodaxSummaries() {
  if (indodaxCache && Date.now() - indodaxCache.at < 60_000) return indodaxCache.data;
  const data = await getJson("https://indodax.com/api/summaries");
  indodaxCache = { at: Date.now(), data };
  return data;
}

async function quoteIndodax(symbol: string): Promise<Quote> {
  const data = await indodaxSummaries();
  const key = `${symbol.toLowerCase()}_idr`;
  const t = data?.tickers?.[key];
  const price = num(t?.last);
  if (price == null) throw new Error(`${symbol} tidak ada di Indodax`);
  return { price, prevClose: num(data?.prices_24h?.[key.replace("_", "")]), name: t?.name || null, source: "indodax" };
}

async function quoteCoinGecko(symbol: string): Promise<Quote> {
  const search = await getJson(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`);
  const coin = (search?.coins || []).find((c: Json) => String(c.symbol).toUpperCase() === symbol);
  if (!coin) throw new Error(`${symbol} tidak ditemukan di CoinGecko`);
  const p = await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin.id)}&vs_currencies=idr&include_24hr_change=true`);
  const price = num(p?.[coin.id]?.idr);
  if (price == null) throw new Error(`Harga ${symbol} tidak tersedia di CoinGecko`);
  const change = Number(p?.[coin.id]?.idr_24h_change);
  const prevClose = Number.isFinite(change) ? price / (1 + change / 100) : null;
  return { price, prevClose, name: coin.name || null, source: "coingecko" };
}

export async function quoteCrypto(symbol: string): Promise<Quote> {
  try {
    return await quoteIndodax(symbol);
  } catch (first) {
    try {
      return await quoteCoinGecko(symbol);
    } catch {
      throw first;
    }
  }
}

export function fetchQuote(kind: InvestmentKind, symbol: string): Promise<Quote> {
  return kind === "stock" ? quoteStock(symbol) : quoteCrypto(symbol);
}
