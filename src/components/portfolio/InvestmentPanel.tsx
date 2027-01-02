"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, RefreshCw, Trash2 } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { canWrite } from "@/lib/users";
import { MASKED_AMOUNT } from "@/lib/format";
import {
  DEFAULT_FEE_PCT,
  LOT_SIZE,
  buildHolding,
  dividendsByYear,
  formatQuantity,
  formatUnitPrice,
  isValidSymbol,
  normalizeSymbol,
  summarize,
  type Holding,
  type InvestmentKind,
} from "@/lib/investments";
import { DatePicker } from "@/components/ui/DatePicker";
import { InlineHelp } from "@/components/ui/InlineHelp";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { CountUp, Empty, panel, rise, stagger } from "@/components/dashboard/motionKit";
import { AlertEditor } from "./AlertEditor";
import { PlanSection, type PlanPrefill } from "./PlanSection";
import { Signed, btnGhost, btnPrimary, btnSecondary, iconBtn, input, labelCls, parseNumber, shortDate, toInput, todayYmd } from "./shared";

const COPY: Record<InvestmentKind, { noun: string; codeLabel: string; codePh: string; qtyLabel: string; qtyPh: string; priceLabel: string; empty: string }> = {
  stock: {
    noun: "saham",
    codeLabel: "Kode saham",
    codePh: "BBCA",
    qtyLabel: "Jumlah (lot)",
    qtyPh: "1",
    priceLabel: "Harga per lembar",
    empty: "Belum ada saham. Catat pembelian pertama lo di form sebelah, harga terkini diambil otomatis dari bursa.",
  },
  crypto: {
    noun: "kripto",
    codeLabel: "Kode koin",
    codePh: "BTC",
    qtyLabel: "Jumlah koin",
    qtyPh: "0,0025",
    priceLabel: "Harga per koin",
    empty: "Belum ada kripto. Catat pembelian pertama lo di form sebelah, harga diambil otomatis dari Indodax.",
  },
};

const SOURCE_LABEL: Record<string, string> = { yahoo: "Yahoo Finance", indodax: "Indodax", coingecko: "CoinGecko" };

const timeLabel = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : null;

type Side = "buy" | "sell" | "dividend";

export function InvestmentPanel({ kind }: { kind: InvestmentKind }) {
  const {
    user,
    investments,
    banks,
    hideNumbers,
    formatRp,
    showAlert,
    showConfirm,
    addInvestmentTrade,
    addDividend,
    deleteInvestmentTrade,
    deleteInvestmentAsset,
    updateInvestmentAsset,
    refreshInvestmentPrices,
  } = useAppState();
  const writable = canWrite(user?.role);
  const copy = COPY[kind];

  const { holdings, broken } = useMemo(() => {
    const list: Holding[] = [];
    const bad: string[] = [];
    for (const a of investments.filter((x) => x.kind === kind)) {
      try {
        list.push(buildHolding(a));
      } catch {
        bad.push(a.symbol);
      }
    }
    list.sort((a, b) => b.value - a.value);
    return { holdings: list, broken: bad };
  }, [investments, kind]);
  const held = holdings.filter((h) => h.quantity > 0);
  const sold = holdings.filter((h) => h.quantity === 0);
  const totals = summarize(holdings);
  const latest = holdings.reduce<string | null>((m, h) => (h.asset.last_price_at && (!m || h.asset.last_price_at > m) ? h.asset.last_price_at : m), null);
  const dividendYears = kind === "stock" ? dividendsByYear(investments.filter((a) => a.kind === "stock")) : [];
  const sources = [...new Set(holdings.map((h) => h.asset.last_price_source).filter(Boolean))].map((s) => SOURCE_LABEL[s!] || s);

  // ----- Perbarui harga -----
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    const res = await refreshInvestmentPrices(true);
    setRefreshing(false);
    if (res.status !== "success") return showAlert(res.message || "Gagal memperbarui harga.", "error");
    const failed: { symbol: string }[] = res.data?.failed || [];
    if (failed.length) showAlert(`Harga ${failed.map((f) => f.symbol).join(", ")} gagal diambil, dipakai harga terakhir.`, "info", "Sebagian harga gagal");
    else showAlert("Harga terkini sudah diambil.", "success", "Harga diperbarui");
  };

  // ----- Form beli / jual -----
  const debitBanks = banks.filter((b) => b.account_type !== "credit_card" && b.account_type !== "paylater");
  const [side, setSide] = useState<Side>("buy");
  const [symbol, setSymbol] = useState("");
  const [date, setDate] = useState(todayYmd);
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [fee, setFee] = useState("");
  const [feeTouched, setFeeTouched] = useState(false);
  const [bankId, setBankId] = useState<string>(() => debitBanks.find((b) => b.account_type === "bank")?.id ?? debitBanks[0]?.id ?? "");
  const [broker, setBroker] = useState("");
  const [saving, setSaving] = useState(false);
  const [dividend, setDividend] = useState("");
  const [note, setNote] = useState("");
  // Pembelian dari rencana beli rutin: jadwalnya maju sebulan setelah disimpan
  const [plan, setPlan] = useState<PlanPrefill["plan"] | null>(null);

  const units = (() => {
    const q = parseNumber(qty);
    if (!Number.isFinite(q)) return NaN;
    return kind === "stock" ? Math.round(q * LOT_SIZE) : q;
  })();
  const unitPrice = parseNumber(price);
  const gross = Number.isFinite(units) && Number.isFinite(unitPrice) ? units * unitPrice : 0;
  const autoFee = side === "dividend" ? 0 : Math.round((gross * DEFAULT_FEE_PCT[kind][side]) / 100);
  const feeValue = feeTouched ? parseNumber(fee) || 0 : autoFee;
  const total = side === "buy" ? gross + feeValue : gross - feeValue;
  const dividendValue = parseNumber(dividend);

  const scrollToForm = () => document.getElementById(`invest-form-${kind}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const pick = (h: Holding, s: Side) => {
    setSide(s);
    setPlan(null);
    setSymbol(h.asset.symbol);
    if (s !== "dividend" && h.price) setPrice(toInput(h.price));
    if (s === "sell") setQty(kind === "stock" ? toInput(h.quantity / LOT_SIZE) : toInput(h.quantity));
    setFeeTouched(false);
    scrollToForm();
  };

  const prefillPlan = ({ plan: p, price: planPrice, order }: PlanPrefill) => {
    setSide("buy");
    setPlan(p);
    setSymbol(p.symbol);
    setDate(todayYmd());
    setPrice(planPrice != null ? toInput(planPrice) : "");
    setQty(order && !order.tooSmall ? (kind === "stock" ? toInput(order.quantity / LOT_SIZE) : toInput(order.quantity)) : "");
    setBankId(p.bank_id ?? "");
    setBroker(p.broker ?? "");
    setFeeTouched(false);
    scrollToForm();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (side === "dividend") {
      if (!symbol) return showAlert("Pilih saham yang membagi dividen.", "error");
      if (!Number.isFinite(dividendValue) || dividendValue <= 0) return showAlert("Isi jumlah dividen yang diterima.", "error");
      setSaving(true);
      const res = await addDividend({ symbol, date, amount: dividendValue, bankId: bankId || null, note: note || undefined });
      setSaving(false);
      if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan.", "error");
      showAlert(res.message || "Tersimpan.", "success", "Dividen tercatat");
      setDividend("");
      setNote("");
      return;
    }
    const code = normalizeSymbol(kind, symbol);
    if (!isValidSymbol(kind, code)) return showAlert(kind === "stock" ? "Kode saham harus 4 huruf, misal BBCA." : "Isi kode koin, misal BTC.", "error");
    if (!Number.isFinite(units) || units <= 0) return showAlert("Isi jumlah yang valid.", "error");
    if (kind === "stock" && !Number.isInteger(units)) return showAlert("Jumlah lot tidak valid.", "error");
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return showAlert("Isi harga yang valid.", "error");
    setSaving(true);
    const planId = side === "buy" && plan && plan.symbol === code ? plan.id : undefined;
    const res = await addInvestmentTrade({
      kind,
      symbol: code,
      side,
      date,
      quantity: units,
      price: unitPrice,
      fee: feeValue,
      bankId: bankId || null,
      broker: broker || undefined,
      note: planId ? "Beli rutin" : undefined,
      planId,
    });
    setSaving(false);
    if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan.", "error");
    showAlert(res.message || "Tersimpan.", "success", planId ? "Beli rutin tercatat" : side === "buy" ? "Pembelian tercatat" : "Penjualan tercatat");
    setPlan(null);
    setQty("");
    setPrice("");
    setFee("");
    setFeeTouched(false);
  };

  // ----- Detail per aset -----
  const [open, setOpen] = useState<string | null>(null);
  const [manualFor, setManualFor] = useState<string | null>(null);
  const [manualPrice, setManualPrice] = useState("");

  const saveManual = async (h: Holding, useManual: boolean) => {
    const v = parseNumber(manualPrice);
    if (useManual && (!Number.isFinite(v) || v <= 0)) return showAlert("Isi harga manual yang valid.", "error");
    const res = await updateInvestmentAsset(useManual ? { id: h.asset.id, priceSource: "manual", manualPrice: v } : { id: h.asset.id, priceSource: "auto" });
    if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan harga.", "error");
    setManualFor(null);
    showAlert(useManual ? `Harga ${h.asset.symbol} diatur manual.` : `Harga ${h.asset.symbol} kembali otomatis.`, "success");
  };

  const removeTrade = (id: string, label: string) =>
    showConfirm(
      `Hapus transaksi "${label}"? Transaksi rekening yang terhubung ikut dihapus.`,
      async () => {
        const res = await deleteInvestmentTrade(id);
        showAlert(res.message || (res.status === "success" ? "Dihapus." : "Gagal menghapus."), res.status === "success" ? "success" : "error");
      },
      { title: "Hapus transaksi investasi", type: "danger" }
    );

  const removeAsset = (h: Holding) =>
    showConfirm(
      `Hapus ${h.asset.symbol} beserta ${h.asset.trades.length} transaksinya? Transaksi rekening yang terhubung ikut dihapus.`,
      async () => {
        const res = await deleteInvestmentAsset(h.asset.id);
        showAlert(res.message || (res.status === "success" ? "Dihapus." : "Gagal menghapus."), res.status === "success" ? "success" : "error");
      },
      { title: `Hapus ${h.asset.symbol}`, type: "danger" }
    );

  const qtyText = (q: number) => (hideNumbers ? "••" : formatQuantity(kind, q));
  const priceText = (p: number | null) => (p == null ? "–" : hideNumbers ? MASKED_AMOUNT : formatUnitPrice(p));
  const heldSymbols = held.map((h) => h.asset.symbol);
  // Dividen bisa untuk saham yang sudah dijual juga (dividen cair setelah jual)
  const allSymbols = holdings.map((h) => h.asset.symbol).sort();

  return (
    <div className="space-y-6">
      {/* Ringkasan */}
      <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-sm text-fg-secondary">
              Nilai pasar {copy.noun}
              <InlineHelp label={`Nilai pasar ${copy.noun}`}>
                Jumlah yang lo pegang dikali harga terkini. Modal dihitung pakai harga rata-rata tertimbang (termasuk fee beli), sama seperti di aplikasi broker.
              </InlineHelp>
            </h2>
            <p className="mt-1 font-heading text-4xl font-medium tracking-[var(--tracking-display)] text-fg tabular-nums">
              <CountUp value={totals.value} format={formatRp} />
            </p>
            <p className="mt-1 text-sm text-fg-muted" role="status">
              {totals.count > 0
                ? `${totals.count} aset${latest ? ` · harga ${timeLabel(latest)}` : ""}${sources.length ? ` · ${sources.join(", ")}` : ""}`
                : "Belum ada aset"}
            </p>
          </div>
          {holdings.length > 0 && (
            <button type="button" onClick={refresh} disabled={refreshing} className={btnSecondary}>
              <RefreshCw className={`size-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`} strokeWidth={1.75} aria-hidden="true" />
              {refreshing ? "Mengambil harga..." : "Perbarui harga"}
            </button>
          )}
        </div>
        <dl className={`mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line-subtle pt-4 text-sm ${kind === "stock" ? "sm:grid-cols-3 lg:grid-cols-5" : "sm:grid-cols-4"}`}>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Modal</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">{formatRp(totals.cost)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Untung/rugi belum dijual</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums">
              <Signed value={totals.unrealized} pct={totals.unrealizedPct} hide={hideNumbers} format={formatRp} />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Untung/rugi terealisasi</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums">
              <Signed value={totals.realized} hide={hideNumbers} format={formatRp} />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">{kind === "stock" ? "Hari ini" : "24 jam"}</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums">
              {totals.dayChange == null ? <span className="text-fg-muted">–</span> : <Signed value={totals.dayChange} hide={hideNumbers} format={formatRp} />}
            </dd>
          </div>
          {kind === "stock" && (
            <div className="min-w-0">
              <dt className="text-xs text-fg-muted">Dividen diterima</dt>
              <dd className="mt-0.5 min-w-0 tabular-nums">
                <span className="block truncate font-medium text-fg">
                  {totals.dividends > 0 ? <Signed value={totals.dividends} hide={hideNumbers} format={formatRp} /> : <span className="text-fg-muted">–</span>}
                </span>
                {dividendYears.length > 0 && (
                  <span className="mt-0.5 block truncate text-xs text-fg-muted">
                    {dividendYears
                      .slice(0, 2)
                      .map((y) => `${y.year} ${hideNumbers ? MASKED_AMOUNT : formatRp(y.total)}`)
                      .join(" · ")}
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>
        {broken.length > 0 && (
          <p role="alert" className="mt-4 text-sm text-danger">
            Data {broken.join(", ")} tidak konsisten (jumlah jual melebihi beli). Cek riwayatnya.
          </p>
        )}
      </motion.section>

      <PlanSection kind={kind} writable={writable} onPrefill={prefillPlan} />

      <div className={`grid grid-cols-1 gap-6 ${writable ? "lg:grid-cols-3" : ""}`}>
        {/* Form */}
        {writable && (
          <section id={`invest-form-${kind}`} className={`${panel} scroll-mt-24 p-5 sm:p-6 lg:col-span-1`} aria-labelledby={`invest-form-title-${kind}`}>
            <h2 id={`invest-form-title-${kind}`} className="text-base font-medium text-fg">
              Catat transaksi {copy.noun}
            </h2>
            <form onSubmit={submit} className="mt-4 space-y-4">
              <SegmentedControl
                label="Jenis transaksi"
                fullWidth
                value={side}
                onValueChange={(v) => {
                  setSide(v as Side);
                  setFeeTouched(false);
                  if (v !== "buy") setPlan(null);
                  if (v !== "buy" && symbol && !allSymbols.includes(symbol)) setSymbol("");
                }}
                options={[
                  { value: "buy", label: "Beli" },
                  { value: "sell", label: "Jual" },
                  ...(kind === "stock" ? [{ value: "dividend", label: "Dividen" }] : []),
                ]}
              />
              {plan && side === "buy" && (
                <div className="flex items-start justify-between gap-3 rounded-xl border border-line-subtle bg-accent-subtle/40 p-3 text-sm">
                  <p className="text-fg-secondary">
                    Dari beli rutin {plan.symbol}, anggaran {hideNumbers ? MASKED_AMOUNT : formatRp(plan.amount)}. Setelah disimpan, jadwal maju ke bulan depan.
                  </p>
                  <button type="button" className={btnGhost} onClick={() => setPlan(null)}>
                    Lepas
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`sym-${kind}`} className={labelCls}>
                    {copy.codeLabel}
                  </label>
                  {side !== "buy" ? (
                    <select id={`sym-${kind}`} value={symbol} onChange={(e) => setSymbol(e.target.value)} className={input} required>
                      <option value="">Pilih...</option>
                      {(side === "sell" ? heldSymbols : allSymbols).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`sym-${kind}`}
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                      placeholder={copy.codePh}
                      autoCapitalize="characters"
                      autoComplete="off"
                      maxLength={kind === "stock" ? 7 : 10}
                      className={input}
                      required
                    />
                  )}
                </div>
                <div>
                  <span className={labelCls}>Tanggal</span>
                  <DatePicker value={date} onChange={setDate} />
                </div>
              </div>
              {side === "dividend" ? (
                <>
                  <div>
                    <label htmlFor={`div-${kind}`} className={labelCls}>
                      Dividen diterima (bersih)
                    </label>
                    <input id={`div-${kind}`} inputMode="decimal" value={dividend} onChange={(e) => setDividend(e.target.value)} placeholder="Rp 0" className={input} required />
                    <p className="mt-1 text-xs text-fg-muted">Jumlah yang masuk ke RDN atau rekening, sudah dipotong pajak 10%.</p>
                  </div>
                  <div>
                    <label htmlFor={`note-${kind}`} className={labelCls}>
                      Catatan <span className="text-fg-muted">(opsional)</span>
                    </label>
                    <input id={`note-${kind}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dividen final 2026" maxLength={160} className={input} />
                  </div>
                </>
              ) : (
                <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={`qty-${kind}`} className={labelCls}>
                      {copy.qtyLabel}
                    </label>
                    <input id={`qty-${kind}`} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={copy.qtyPh} className={input} required />
                  </div>
                  <div>
                    <label htmlFor={`price-${kind}`} className={labelCls}>
                      {copy.priceLabel}
                    </label>
                    <input id={`price-${kind}`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Rp 0" className={input} required />
                  </div>
                </div>
                {kind === "stock" && Number.isFinite(units) && units > 0 && <p className="-mt-2 text-xs text-fg-muted">= {new Intl.NumberFormat("id-ID").format(units)} lembar</p>}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={`fee-${kind}`} className={labelCls}>
                      Fee broker
                    </label>
                    <input
                      id={`fee-${kind}`}
                      inputMode="decimal"
                      value={feeTouched ? fee : autoFee ? new Intl.NumberFormat("id-ID").format(autoFee) : ""}
                      onChange={(e) => {
                        setFeeTouched(true);
                        setFee(e.target.value);
                      }}
                      placeholder="Rp 0"
                      className={input}
                    />
                  </div>
                  <div>
                    <label htmlFor={`broker-${kind}`} className={labelCls}>
                      Broker <span className="text-fg-muted">(opsional)</span>
                    </label>
                    <input id={`broker-${kind}`} value={broker} onChange={(e) => setBroker(e.target.value)} placeholder={kind === "stock" ? "Stockbit" : "Indodax"} maxLength={60} className={input} />
                  </div>
                </div>
                {!feeTouched && (
                  <p className="-mt-2 text-xs text-fg-muted">
                    Otomatis {DEFAULT_FEE_PCT[kind][side].toLocaleString("id-ID")}% dari nilai transaksi. Ubah kalau beda dengan broker lo.
                  </p>
                )}
                </>
              )}
              <div>
                <label htmlFor={`bank-${kind}`} className={labelCls}>
                  {side === "buy" ? "Dana dari rekening" : "Uang masuk ke rekening"}
                </label>
                <select id={`bank-${kind}`} value={bankId} onChange={(e) => setBankId(e.target.value)} className={input}>
                  {debitBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                  <option value="">Tanpa rekening (aset lama, saldo tidak berubah)</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-4">
                <div className="min-w-0 text-sm">
                  <p className="text-xs text-fg-muted">{side === "buy" ? "Total dibayar" : "Total diterima"}</p>
                  <p className="truncate font-medium tabular-nums text-fg">
                    {side === "dividend"
                      ? Number.isFinite(dividendValue) && dividendValue > 0
                        ? formatRp(dividendValue)
                        : "–"
                      : gross > 0
                        ? formatRp(Math.max(0, total))
                        : "–"}
                  </p>
                </div>
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving ? "Menyimpan..." : side === "buy" ? "Simpan pembelian" : side === "sell" ? "Simpan penjualan" : "Simpan dividen"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Daftar aset */}
        <section className={`${panel} p-5 sm:p-6 ${writable ? "lg:col-span-2" : ""}`} aria-labelledby={`invest-list-${kind}`}>
          <h2 id={`invest-list-${kind}`} className="text-base font-medium text-fg">
            {kind === "stock" ? "Saham yang dimiliki" : "Kripto yang dimiliki"}
          </h2>
          {held.length === 0 ? (
            <div className="mt-4">
              <Empty>{copy.empty}</Empty>
            </div>
          ) : (
            <motion.ul variants={stagger()} initial="hidden" animate="show" className="mt-2 divide-y divide-line-subtle">
              {held.map((h) => {
                const isOpen = open === h.asset.id;
                return (
                  <motion.li key={h.asset.id} variants={rise} className="py-4">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] sm:items-center">
                      <div className="min-w-0">
                        <p className="font-medium text-fg">{h.asset.symbol}</p>
                        <p className="truncate text-xs text-fg-muted">{h.asset.name || "–"}</p>
                      </div>
                      <div className="min-w-0 text-right sm:text-left">
                        <p className="text-xs text-fg-muted sm:hidden">Nilai</p>
                        <p className="truncate font-medium tabular-nums text-fg">{formatRp(h.value)}</p>
                        <p className="truncate text-xs text-fg-muted">{qtyText(h.quantity)}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-fg-muted">Harga terkini</p>
                        <p className="break-words text-sm tabular-nums text-fg">{priceText(h.price)}</p>
                        <p className="break-words text-xs tabular-nums text-fg-muted">Rata-rata {priceText(h.avgPrice)}</p>
                        <p className="truncate text-xs text-fg-muted">
                          {h.priceOrigin === "manual"
                            ? "Harga manual"
                            : h.priceOrigin === "stale"
                              ? `Harga lama, ${timeLabel(h.asset.last_price_at)}`
                              : h.priceOrigin === "none"
                                ? "Harga belum tersedia"
                                : h.dayChangePct != null
                                  ? `${kind === "stock" ? "Hari ini" : "24 jam"} ${hideNumbers ? "••%" : `${h.dayChangePct > 0 ? "+" : ""}${h.dayChangePct.toFixed(1)}%`}`
                                  : SOURCE_LABEL[h.asset.last_price_source || ""] || ""}
                        </p>
                      </div>
                      <div className="min-w-0 text-right">
                        <p className="text-xs text-fg-muted">Untung/rugi</p>
                        <p className="truncate text-sm font-medium tabular-nums">
                          <Signed value={h.unrealized} pct={h.unrealizedPct} hide={hideNumbers} format={formatRp} />
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {writable && (
                        <>
                          <button type="button" className={btnGhost} onClick={() => pick(h, "buy")}>
                            Beli lagi
                          </button>
                          <button type="button" className={btnGhost} onClick={() => pick(h, "sell")}>
                            Jual
                          </button>
                        </>
                      )}
                      <button type="button" className={btnGhost} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.asset.id)}>
                        Riwayat & harga
                        <ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <AssetDetail
                            holding={h}
                            kind={kind}
                            writable={writable}
                            hide={hideNumbers}
                            formatRp={formatRp}
                            manualOpen={manualFor === h.asset.id}
                            manualPrice={manualPrice}
                            setManualPrice={setManualPrice}
                            onManualOpen={() => {
                              setManualFor(h.asset.id);
                              setManualPrice(h.asset.manual_price ? String(h.asset.manual_price).replace(".", ",") : "");
                            }}
                            onManualCancel={() => setManualFor(null)}
                            onManualSave={(useManual) => saveManual(h, useManual)}
                            onDeleteTrade={removeTrade}
                            onDeleteAsset={() => removeAsset(h)}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.li>
                );
              })}
            </motion.ul>
          )}

          {sold.length > 0 && (
            <details className="mt-4 border-t border-line-subtle pt-4">
              <summary className="cursor-pointer text-sm font-medium text-fg-secondary">Sudah dijual semua ({sold.length})</summary>
              <ul className="mt-2 divide-y divide-line-subtle">
                {sold.map((h) => (
                  <li key={h.asset.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-fg">{h.asset.symbol}</span> <span className="text-fg-muted">{h.asset.name}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <Signed value={h.realized} hide={hideNumbers} format={formatRp} />
                      {writable && (
                        <button type="button" onClick={() => removeAsset(h)} aria-label={`Hapus ${h.asset.symbol}`} className={iconBtn}>
                          <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}

function AssetDetail({
  holding: h,
  kind,
  writable,
  hide,
  formatRp,
  manualOpen,
  manualPrice,
  setManualPrice,
  onManualOpen,
  onManualCancel,
  onManualSave,
  onDeleteTrade,
  onDeleteAsset,
}: {
  holding: Holding;
  kind: InvestmentKind;
  writable: boolean;
  hide: boolean;
  formatRp: (v: number) => string;
  manualOpen: boolean;
  manualPrice: string;
  setManualPrice: (v: string) => void;
  onManualOpen: () => void;
  onManualCancel: () => void;
  onManualSave: (useManual: boolean) => void;
  onDeleteTrade: (id: string, label: string) => void;
  onDeleteAsset: () => void;
}) {
  const trades = [...h.asset.trades].reverse();
  return (
    <div className="mt-3 rounded-2xl border border-line-subtle p-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-fg-muted">Modal</dt>
          <dd className="tabular-nums text-fg">{formatRp(h.cost)}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">Total dibeli</dt>
          <dd className="tabular-nums text-fg">{formatRp(h.invested)}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">Terealisasi</dt>
          <dd className="tabular-nums">
            <Signed value={h.realized} hide={hide} format={formatRp} />
          </dd>
        </div>
        {kind === "stock" && h.dividends > 0 && (
          <div>
            <dt className="text-xs text-fg-muted">Dividen</dt>
            <dd className="tabular-nums">
              <Signed value={h.dividends} hide={hide} format={formatRp} />
              {h.invested > 0 && !hide && <span className="ml-1 text-xs text-fg-muted">({((h.dividends / h.invested) * 100).toFixed(1)}% dari total beli)</span>}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-fg-muted">Sumber harga</dt>
          <dd className="text-fg">{h.asset.price_source === "manual" ? "Manual" : SOURCE_LABEL[h.asset.last_price_source || ""] || "Otomatis"}</dd>
        </div>
      </dl>

      {writable && (
        <div className="mt-3">
          {manualOpen ? (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-40 flex-1">
                <label htmlFor={`manual-${h.asset.id}`} className={labelCls}>
                  Harga manual per {kind === "stock" ? "lembar" : "koin"}
                </label>
                <input id={`manual-${h.asset.id}`} inputMode="decimal" value={manualPrice} onChange={(e) => setManualPrice(e.target.value)} placeholder="Rp 0" className={input} />
              </div>
              <button type="button" className={btnPrimary} onClick={() => onManualSave(true)}>
                Pakai harga ini
              </button>
              {h.asset.price_source === "manual" && (
                <button type="button" className={btnSecondary} onClick={() => onManualSave(false)}>
                  Kembali otomatis
                </button>
              )}
              <button type="button" className={btnSecondary} onClick={onManualCancel}>
                Batal
              </button>
            </div>
          ) : (
            <button type="button" className={btnGhost} onClick={onManualOpen}>
              {h.asset.price_source === "manual" ? "Ubah harga manual" : "Atur harga manual"}
            </button>
          )}
        </div>
      )}

      <h3 className="mt-4 text-sm font-medium text-fg">Riwayat transaksi</h3>
      <ul className="mt-1 divide-y divide-line-subtle">
        {trades.map((t) => {
          const isDiv = t.side === "dividend";
          const label = isDiv ? `Dividen ${h.asset.symbol} ${shortDate(t.date)}` : `${t.side === "buy" ? "Beli" : "Jual"} ${h.asset.symbol} ${formatQuantity(kind, t.quantity)}`;
          const cash = t.side === "buy" ? t.quantity * t.price + t.fee : t.quantity * t.price - t.fee;
          return (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate text-fg">
                  {isDiv ? (
                    <>
                      <span className="text-success">Dividen</span>
                      {t.note ? <span className="text-fg-muted"> · {t.note}</span> : null}
                    </>
                  ) : (
                    <>
                      <span className={t.side === "sell" ? "text-accent-strong" : ""}>{t.side === "buy" ? "Beli" : "Jual"}</span>{" "}
                      {hide ? "••" : formatQuantity(kind, t.quantity)} @{hide ? MASKED_AMOUNT : formatUnitPrice(t.price)}
                      {t.note === "Beli rutin" ? <span className="text-fg-muted"> · beli rutin</span> : null}
                    </>
                  )}
                </p>
                <p className="truncate text-xs text-fg-muted">
                  {shortDate(t.date)}
                  {t.bank_name ? ` · ${t.side === "buy" ? "dari" : "ke"} ${t.bank_name}` : " · tanpa rekening"}
                  {t.broker ? ` · ${t.broker}` : ""}
                  {t.fee ? ` · fee ${hide ? "••" : formatRp(t.fee)}` : ""}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1">
                <span className="tabular-nums text-fg">{hide ? MASKED_AMOUNT : formatRp(cash)}</span>
                {writable && (
                  <button type="button" onClick={() => onDeleteTrade(t.id, label)} aria-label={`Hapus ${label}`} className={iconBtn}>
                    <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <AlertEditor holding={h} kind={kind} writable={writable} hide={hide} />
      {writable && (
        <button type="button" onClick={onDeleteAsset} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-danger hover:bg-surface-muted">
          <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Hapus {h.asset.symbol} dan semua riwayatnya
        </button>
      )}
    </div>
  );
}
