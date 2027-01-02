"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Trash2 } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { MASKED_AMOUNT } from "@/lib/format";
import {
  currentPrice,
  daysToDue,
  formatQuantity,
  formatUnitPrice,
  isValidSymbol,
  normalizeSymbol,
  planOrder,
  type InvestmentKind,
  type InvestmentPlanRecord,
  type PlanOrder,
} from "@/lib/investments";
import { InlineHelp } from "@/components/ui/InlineHelp";
import { panel, rise } from "@/components/dashboard/motionKit";
import { btnGhost, btnPrimary, btnSecondary, iconBtn, input, labelCls, parseNumber, shortDate, todayYmd } from "./shared";

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

function dueLabel(days: number) {
  if (days < 0) return `Terlewat ${-days} hari`;
  if (days === 0) return "Jatuh tempo hari ini";
  if (days === 1) return "Besok";
  return `${days} hari lagi`;
}

export interface PlanPrefill {
  plan: InvestmentPlanRecord;
  price: number | null;
  order: PlanOrder | null;
}

/**
 * Beli rutin (DCA): rencana per aset. Tidak ada yang dicatat otomatis. Saat jatuh tempo,
 * "Catat sekarang" menghitung jumlah dari anggaran dan harga terkini lalu minta konfirmasi;
 * "Ubah dulu" mengisi form supaya harga/jumlah bisa disesuaikan dengan eksekusi di broker.
 */
export function PlanSection({ kind, writable, onPrefill }: { kind: InvestmentKind; writable: boolean; onPrefill: (p: PlanPrefill) => void }) {
  const { investmentPlans, investments, banks, formatRp, hideNumbers, showAlert, showConfirm, saveInvestmentPlan, deleteInvestmentPlan, addInvestmentTrade } =
    useAppState();
  const plans = investmentPlans.filter((p) => p.kind === kind);
  const debitBanks = banks.filter((b) => b.account_type !== "credit_card" && b.account_type !== "paylater");
  const noun = kind === "stock" ? "saham" : "kripto";

  const [adding, setAdding] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(() => Math.min(new Date().getDate(), 28));
  const [bankId, setBankId] = useState<string>(() => debitBanks.find((b) => b.account_type === "bank")?.id ?? debitBanks[0]?.id ?? "");
  const [broker, setBroker] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  if (!writable && plans.length === 0) return null;

  const priceFor = (p: InvestmentPlanRecord) => {
    const asset = investments.find((a) => a.kind === p.kind && a.symbol === p.symbol);
    return asset ? currentPrice(asset) : { price: null, origin: "none" as const };
  };

  const money = (v: number) => (hideNumbers ? MASKED_AMOUNT : formatRp(v));

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeSymbol(kind, symbol);
    if (!isValidSymbol(kind, code)) return showAlert(kind === "stock" ? "Kode saham harus 4 huruf, misal BBCA." : "Isi kode koin, misal BTC.", "error");
    const a = parseNumber(amount);
    if (!Number.isFinite(a) || a < 10_000) return showAlert("Anggaran minimal Rp10.000.", "error");
    setBusy("new");
    const res = await saveInvestmentPlan({ kind, symbol: code, amount: a, dayOfMonth: day, bankId: bankId || null, broker: broker || undefined });
    setBusy(null);
    if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan.", "error");
    showAlert(res.message || "Tersimpan.", "success", "Beli rutin dibuat");
    setAdding(false);
    setSymbol("");
    setAmount("");
    setBroker("");
  };

  const recordNow = (p: InvestmentPlanRecord, price: number, order: PlanOrder) =>
    showConfirm(
      `Beli ${p.symbol} ${formatQuantity(kind, order.quantity)} @${formatUnitPrice(price)}, total ${formatRp(order.total)}${p.bank_name ? ` dari ${p.bank_name}` : ""}? Kalau harga eksekusi di broker beda, pakai "Ubah dulu".`,
      async () => {
        setBusy(p.id);
        const res = await addInvestmentTrade({
          kind,
          symbol: p.symbol,
          side: "buy",
          date: todayYmd(),
          quantity: order.quantity,
          price,
          fee: order.fee,
          bankId: p.bank_id,
          broker: p.broker || undefined,
          note: "Beli rutin",
          planId: p.id,
        });
        setBusy(null);
        showAlert(res.message || (res.status === "success" ? "Tercatat." : "Gagal menyimpan."), res.status === "success" ? "success" : "error", res.status === "success" ? "Beli rutin tercatat" : undefined);
      },
      { title: `Catat beli rutin ${p.symbol}` }
    );

  const skip = (p: InvestmentPlanRecord) =>
    showConfirm(
      `Lewati jadwal ${p.symbol} tanggal ${shortDate(p.next_due)}? Pengingat berikutnya bulan depan.`,
      async () => {
        const res = await saveInvestmentPlan({ id: p.id, skip: true });
        showAlert(res.message || "Dilewati.", res.status === "success" ? "success" : "error");
      },
      { title: "Lewati beli rutin" }
    );

  const togglePause = async (p: InvestmentPlanRecord) => {
    setBusy(p.id);
    const res = await saveInvestmentPlan({ id: p.id, active: !p.active });
    setBusy(null);
    if (res.status !== "success") showAlert(res.message || "Gagal mengubah.", "error");
    else showAlert(p.active ? `Beli rutin ${p.symbol} dijeda.` : `Beli rutin ${p.symbol} aktif lagi.`, "success");
  };

  const remove = (p: InvestmentPlanRecord) =>
    showConfirm(
      `Hapus beli rutin ${p.symbol}? Riwayat pembelian yang sudah tercatat tetap ada.`,
      async () => {
        const res = await deleteInvestmentPlan(p.id);
        showAlert(res.message || "Dihapus.", res.status === "success" ? "success" : "error");
      },
      { title: "Hapus beli rutin", type: "danger" }
    );

  return (
    <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5 sm:p-6`} aria-labelledby={`plan-title-${kind}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`plan-title-${kind}`} className="flex items-center gap-1.5 text-base font-medium text-fg">
          Beli rutin
          <InlineHelp label="Beli rutin">
            Rencana beli {noun} tiap bulan dengan anggaran tetap (DCA). Aplikasi cuma mengingatkan di lonceng saat jatuh tempo, pembelian baru tercatat setelah lo konfirmasi.
          </InlineHelp>
        </h2>
        {writable && !adding && (
          <button type="button" className={btnGhost} onClick={() => setAdding(true)}>
            Tambah beli rutin
          </button>
        )}
      </div>

      {plans.length === 0 && !adding && <p className="mt-2 text-sm text-fg-muted">Belum ada rencana beli rutin {noun}.</p>}

      {plans.length > 0 && (
        <ul className="mt-2 divide-y divide-line-subtle">
          {plans.map((p) => {
            const days = daysToDue(p.next_due);
            const due = p.active && days <= 0;
            const { price, origin } = priceFor(p);
            const order = price != null ? planOrder(kind, p.amount, price) : null;
            return (
              <li key={p.id} className="py-3.5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="text-sm text-fg">
                      <span className="font-medium">{p.symbol}</span> {money(p.amount)} tiap tanggal {p.day_of_month}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {p.active ? `Berikutnya ${shortDate(p.next_due)}` : "Dijeda"}
                      {p.bank_name ? ` · dari ${p.bank_name}` : " · tanpa rekening"}
                      {p.broker ? ` · ${p.broker}` : ""}
                    </p>
                  </div>
                  {p.active && <span className={`text-xs ${days < 0 ? "text-warning" : days === 0 ? "text-accent-strong" : "text-fg-muted"}`}>{dueLabel(days)}</span>}
                </div>

                {due && (
                  <div className="mt-2 rounded-xl border border-line-subtle bg-surface-muted/50 p-3 text-sm">
                    {price == null ? (
                      <p className="text-fg-muted">Harga {p.symbol} belum ada. Pakai &quot;Ubah dulu&quot; untuk isi harga dari broker.</p>
                    ) : order?.tooSmall ? (
                      <p className="text-warning">
                        Anggaran {money(p.amount)} belum cukup untuk 1 lot di harga {hideNumbers ? MASKED_AMOUNT : formatUnitPrice(price)}.
                      </p>
                    ) : (
                      <p className="text-fg-secondary">
                        Perkiraan {hideNumbers ? "••" : formatQuantity(kind, order!.quantity)} @{hideNumbers ? MASKED_AMOUNT : formatUnitPrice(price)} = {money(order!.total)}
                        {origin === "stale" ? " · harga lama, perbarui dulu kalau perlu" : ""}
                      </p>
                    )}
                    {writable && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={btnPrimary}
                          disabled={busy === p.id || price == null || !order || order.tooSmall}
                          onClick={() => price != null && order && recordNow(p, price, order)}
                        >
                          {busy === p.id ? "Menyimpan..." : "Catat sekarang"}
                        </button>
                        <button type="button" className={btnSecondary} onClick={() => onPrefill({ plan: p, price, order })}>
                          Ubah dulu
                        </button>
                        <button type="button" className={btnSecondary} onClick={() => skip(p)}>
                          Lewati bulan ini
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {writable && (
                  <div className="mt-1.5 flex items-center gap-1">
                    <button type="button" className={btnGhost} disabled={busy === p.id} onClick={() => togglePause(p)}>
                      {p.active ? "Jeda" : "Aktifkan lagi"}
                    </button>
                    <button type="button" onClick={() => remove(p)} aria-label={`Hapus beli rutin ${p.symbol}`} className={iconBtn}>
                      <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {writable && adding && (
        <form onSubmit={create} className="mt-4 grid grid-cols-2 gap-3 border-t border-line-subtle pt-4 sm:grid-cols-5 sm:items-end">
          <div>
            <label htmlFor={`plan-sym-${kind}`} className={labelCls}>
              {kind === "stock" ? "Kode saham" : "Kode koin"}
            </label>
            <input
              id={`plan-sym-${kind}`}
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder={kind === "stock" ? "BBCA" : "BTC"}
              autoComplete="off"
              maxLength={kind === "stock" ? 7 : 10}
              className={input}
              required
            />
          </div>
          <div>
            <label htmlFor={`plan-amt-${kind}`} className={labelCls}>
              Anggaran per bulan
            </label>
            <input id={`plan-amt-${kind}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Rp 500.000" className={input} required />
          </div>
          <div>
            <label htmlFor={`plan-day-${kind}`} className={labelCls}>
              Tiap tanggal
            </label>
            <select id={`plan-day-${kind}`} value={day} onChange={(e) => setDay(Number(e.target.value))} className={input}>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`plan-bank-${kind}`} className={labelCls}>
              Dari rekening
            </label>
            <select id={`plan-bank-${kind}`} value={bankId} onChange={(e) => setBankId(e.target.value)} className={input}>
              {debitBanks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              <option value="">Tanpa rekening</option>
            </select>
          </div>
          <div>
            <label htmlFor={`plan-broker-${kind}`} className={labelCls}>
              Broker <span className="text-fg-muted">(opsional)</span>
            </label>
            <input id={`plan-broker-${kind}`} value={broker} onChange={(e) => setBroker(e.target.value)} placeholder={kind === "stock" ? "Stockbit" : "Indodax"} maxLength={60} className={input} />
          </div>
          <div className="col-span-2 flex flex-wrap justify-end gap-2 sm:col-span-5">
            <button type="button" className={btnSecondary} onClick={() => setAdding(false)}>
              Batal
            </button>
            <button type="submit" className={btnPrimary} disabled={busy === "new"}>
              {busy === "new" ? "Menyimpan..." : "Simpan beli rutin"}
            </button>
          </div>
        </form>
      )}
    </motion.section>
  );
}
