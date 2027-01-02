"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Trash2 } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { canWrite } from "@/lib/users";
import { MASKED_AMOUNT } from "@/lib/format";
import {
  ARO_LABEL,
  DEPOSIT_REMIND_DAYS,
  TAX_FREE_LIMIT,
  TENOR_OPTIONS,
  addMonthsYmd,
  daysBetween,
  defaultTaxPct,
  netInterest,
  payoutInterest,
  summarizeDeposits,
  viewDeposit,
  type AroMode,
  type DepositRecord,
  type DepositView,
} from "@/lib/deposits";
import { DatePicker } from "@/components/ui/DatePicker";
import { InlineHelp } from "@/components/ui/InlineHelp";
import { Bar, CountUp, Empty, panel, rise, stagger } from "@/components/dashboard/motionKit";
import { btnGhost, btnPrimary, btnSecondary, iconBtn, input, labelCls, parseNumber, shortDate, toInput, todayYmd } from "./shared";

const AROS: AroMode[] = ["none", "principal", "principal_interest"];

function daysLeftLabel(days: number) {
  if (days < 0) return `Lewat ${-days} hari`;
  if (days === 0) return "Jatuh tempo hari ini";
  if (days === 1) return "Besok";
  if (days < 45) return `${days} hari lagi`;
  return `${Math.round(days / 30)} bulan lagi`;
}

const pctText = (v: number) => `${toInput(Math.round(v * 100) / 100)}%`;

export function DepositPanel() {
  const { user, deposits, banks, hideNumbers, formatRp, showAlert, showConfirm, addDeposit, depositAction, deleteDeposit } = useAppState();
  const writable = canWrite(user?.role);
  const money = (v: number) => (hideNumbers ? MASKED_AMOUNT : formatRp(v));

  const today = todayYmd();
  const totals = useMemo(() => summarizeDeposits(deposits, today), [deposits, today]);
  const active = useMemo(
    () =>
      deposits
        .filter((d) => d.status === "active")
        .map((d) => viewDeposit(d, today))
        .sort((a, b) => a.daysLeft - b.daysLeft),
    [deposits, today]
  );
  const closed = deposits.filter((d) => d.status !== "active").sort((a, b) => (b.closed_at || "").localeCompare(a.closed_at || ""));

  // ----- Form penempatan -----
  const debitBanks = banks.filter((b) => b.account_type !== "credit_card" && b.account_type !== "paylater");
  const [name, setName] = useState("");
  const [bankId, setBankId] = useState<string>(() => debitBanks.find((b) => b.account_type === "bank")?.id ?? debitBanks[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("");
  const [tenor, setTenor] = useState(3);
  const [start, setStart] = useState(today);
  const [tax, setTax] = useState("");
  const [taxTouched, setTaxTouched] = useState(false);
  const [aro, setAro] = useState<AroMode>("none");
  const [recordTransfer, setRecordTransfer] = useState(true);
  const [saving, setSaving] = useState(false);

  const amountValue = parseNumber(amount);
  const rateValue = parseNumber(rate);
  const taxValue = taxTouched ? parseNumber(tax) : defaultTaxPct(amountValue);
  const maturity = addMonthsYmd(start, tenor);
  const previewDays = daysBetween(start, maturity);
  const preview =
    amountValue > 0 && rateValue > 0 && Number.isFinite(taxValue) ? netInterest(amountValue, rateValue, taxValue, previewDays) : null;
  const bankName = (id: string) => banks.find((b) => b.id === id)?.name ?? "rekening";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankId) return showAlert("Pilih rekening sumber dana.", "error");
    if (!(amountValue > 0)) return showAlert("Isi nominal deposito.", "error");
    if (!(rateValue > 0)) return showAlert("Isi bunga per tahun, misal 4,25.", "error");
    if (!Number.isFinite(taxValue) || taxValue < 0) return showAlert("Pajak bunga tidak valid.", "error");
    setSaving(true);
    const res = await addDeposit({
      name: name.trim() || `Deposito ${bankName(bankId)} ${tenor} bulan`,
      bankId,
      amount: amountValue,
      rate: rateValue,
      tenor,
      startDate: start,
      taxPct: taxValue,
      aro,
      recordTransfer,
    });
    setSaving(false);
    if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan.", "error");
    showAlert(res.message || "Tersimpan.", "success", "Deposito tercatat");
    setName("");
    setAmount("");
    setRate("");
    setTax("");
    setTaxTouched(false);
  };

  // ----- Aksi per deposito -----
  const [action, setAction] = useState<{ id: string; mode: "withdraw" | "rollover" | "edit" } | null>(null);

  const remove = (d: DepositRecord) =>
    showConfirm(
      d.parent_id && d.status === "active"
        ? `Hapus perpanjangan ${d.name}? Deposito sebelumnya akan aktif lagi dan bunga periode itu ikut dihapus.`
        : `Hapus ${d.name}? Transaksi rekening yang terhubung (penempatan, pencairan, bunga) ikut dihapus.`,
      async () => {
        const res = await deleteDeposit(d.id);
        showAlert(res.message || (res.status === "success" ? "Dihapus." : "Gagal menghapus."), res.status === "success" ? "success" : "error");
      },
      { title: `Hapus ${d.name}`, type: "danger" }
    );

  return (
    <div className="space-y-6">
      {/* Ringkasan */}
      <motion.section variants={rise} initial="hidden" animate="show" className={`${panel} p-5 sm:p-6`}>
        <h2 className="flex items-center gap-1.5 text-sm text-fg-secondary">
          Total deposito aktif
          <InlineHelp label="Total deposito aktif">
            Pokok deposito yang masih berjalan. Bunga dihitung harian (hari aktual / 365) lalu dipotong pajak bunga, sama seperti perhitungan bank.
          </InlineHelp>
        </h2>
        <p className="mt-1 font-heading text-4xl font-medium tracking-[var(--tracking-display)] text-fg tabular-nums">
          <CountUp value={totals.principal} format={formatRp} />
        </p>
        <p className="mt-1 text-sm text-fg-muted" role="status">
          {totals.count > 0 && totals.nextMaturity
            ? `${totals.count} deposito · terdekat ${totals.nextMaturity.deposit.name}, ${shortDate(totals.nextMaturity.deposit.maturity_date)} (${daysLeftLabel(totals.nextMaturity.daysLeft).toLowerCase()})`
            : "Belum ada deposito aktif"}
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line-subtle pt-4 text-sm sm:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Bunga berjalan (bersih)</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">{money(totals.accruedNet)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Bunga saat jatuh tempo</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">{money(totals.atMaturityNet)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Rata-rata bunga</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums text-fg">{totals.avgRate == null ? "–" : `${pctText(totals.avgRate)} p.a.`}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-fg-muted">Bunga diterima {today.slice(0, 4)}</dt>
            <dd className="mt-0.5 truncate font-medium tabular-nums text-success">{totals.receivedThisYear > 0 ? money(totals.receivedThisYear) : <span className="text-fg-muted">–</span>}</dd>
          </div>
        </dl>
      </motion.section>

      <div className={`grid grid-cols-1 gap-6 ${writable ? "lg:grid-cols-3" : ""}`}>
        {writable && (
          <section className={`${panel} p-5 sm:p-6 lg:col-span-1`} aria-labelledby="deposit-form-title">
            <h2 id="deposit-form-title" className="text-base font-medium text-fg">
              Tempatkan deposito
            </h2>
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="dep-name" className={labelCls}>
                  Nama <span className="text-fg-muted">(opsional)</span>
                </label>
                <input id="dep-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={`Deposito ${bankName(bankId)} ${tenor} bulan`} maxLength={80} className={input} />
              </div>
              <div>
                <label htmlFor="dep-bank" className={labelCls}>
                  Dana dari rekening
                </label>
                <select id="dep-bank" value={bankId} onChange={(e) => setBankId(e.target.value)} className={input} required>
                  {debitBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dep-amount" className={labelCls}>
                  Nominal
                </label>
                <input id="dep-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Rp 10.000.000" className={input} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dep-rate" className={labelCls}>
                    Bunga (% p.a.)
                  </label>
                  <input id="dep-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="4,25" className={input} required />
                </div>
                <div>
                  <label htmlFor="dep-tax" className={labelCls}>
                    Pajak bunga (%)
                  </label>
                  <input
                    id="dep-tax"
                    inputMode="decimal"
                    value={taxTouched ? tax : String(defaultTaxPct(amountValue))}
                    onChange={(e) => {
                      setTaxTouched(true);
                      setTax(e.target.value);
                    }}
                    className={input}
                  />
                </div>
              </div>
              <p className="-mt-2 text-xs text-fg-muted">
                PPh final 20% dipotong bank, 0% bila total deposito dan tabungan di bank itu paling banyak Rp7,5 juta.
                {!taxTouched && amountValue > 0 && amountValue <= TAX_FREE_LIMIT ? " Nominal ini otomatis 0%." : ""}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dep-tenor" className={labelCls}>
                    Tenor
                  </label>
                  <select id="dep-tenor" value={tenor} onChange={(e) => setTenor(Number(e.target.value))} className={input}>
                    {TENOR_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t} bulan
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={labelCls}>Tanggal mulai</span>
                  <DatePicker value={start} onChange={setStart} />
                </div>
              </div>
              <div>
                <label htmlFor="dep-aro" className={labelCls}>
                  Saat jatuh tempo
                </label>
                <select id="dep-aro" value={aro} onChange={(e) => setAro(e.target.value as AroMode)} className={input}>
                  {AROS.map((a) => (
                    <option key={a} value={a}>
                      {a === "none" ? "Dicairkan ke rekening" : ARO_LABEL[a]}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-start gap-2.5 text-sm text-fg-secondary">
                <input type="checkbox" checked={recordTransfer} onChange={(e) => setRecordTransfer(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
                <span>
                  Kurangi saldo {bankName(bankId)} (catat Transfer Keluar)
                  <span className="block text-xs text-fg-muted">Matikan untuk deposito lama yang uangnya sudah tidak ada di saldo rekening aplikasi.</span>
                </span>
              </label>

              <div className="rounded-xl border border-line-subtle p-3 text-sm">
                <p className="text-fg-secondary">
                  Jatuh tempo <span className="text-fg">{shortDate(maturity)}</span> · {previewDays} hari
                </p>
                {preview ? (
                  <p className="mt-1 text-fg-secondary">
                    Bunga bersih <span className="font-medium text-success tabular-nums">{money(preview.net)}</span>
                    {preview.tax > 0 && <span className="text-fg-muted"> (pajak {money(preview.tax)})</span>}
                    <span className="block text-fg-muted">Total saat jatuh tempo {money(amountValue + preview.net)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-fg-muted">Isi nominal dan bunga untuk melihat perkiraan bunga.</p>
                )}
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving ? "Menyimpan..." : "Simpan deposito"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className={`${panel} p-5 sm:p-6 ${writable ? "lg:col-span-2" : ""}`} aria-labelledby="deposit-list-title">
          <h2 id="deposit-list-title" className="text-base font-medium text-fg">
            Deposito berjalan
          </h2>
          {active.length === 0 ? (
            <div className="mt-4">
              <Empty>Belum ada deposito aktif. Catat penempatan di form sebelah, bunga dan tanggal jatuh tempo dihitung otomatis.</Empty>
            </div>
          ) : (
            <motion.ul variants={stagger()} initial="hidden" animate="show" className="mt-2 divide-y divide-line-subtle">
              {active.map((v) => (
                <motion.li key={v.deposit.id} variants={rise} className="py-4">
                  <DepositRow
                    view={v}
                    writable={writable}
                    money={money}
                    hide={hideNumbers}
                    action={action?.id === v.deposit.id ? action.mode : null}
                    onAction={(mode) => setAction(mode ? { id: v.deposit.id, mode } : null)}
                    onDelete={() => remove(v.deposit)}
                    debitBanks={debitBanks}
                    depositAction={depositAction}
                    showAlert={showAlert}
                  />
                </motion.li>
              ))}
            </motion.ul>
          )}

          {closed.length > 0 && (
            <details className="mt-4 border-t border-line-subtle pt-4">
              <summary className="cursor-pointer text-sm font-medium text-fg-secondary">
                Riwayat ({closed.length}){totals.receivedAll > 0 ? ` · bunga diterima ${money(totals.receivedAll)}` : ""}
              </summary>
              <ul className="mt-2 divide-y divide-line-subtle">
                {closed.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate text-fg">
                        {d.name} <span className="text-fg-muted">{money(d.amount)}</span>
                      </p>
                      <p className="truncate text-xs text-fg-muted">
                        {d.status === "rolled" ? "Diperpanjang" : "Dicairkan"} {d.closed_at ? shortDate(d.closed_at) : ""} · {pctText(d.rate)} · {d.tenor} bulan · {d.bank_name}
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-1">
                      <span className="tabular-nums text-success">{d.interest_paid ? `+${money(d.interest_paid)}` : <span className="text-fg-muted">tanpa bunga</span>}</span>
                      {writable && (
                        <button type="button" onClick={() => remove(d)} aria-label={`Hapus ${d.name}`} className={iconBtn}>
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

interface RowProps {
  view: DepositView;
  writable: boolean;
  hide: boolean;
  money: (v: number) => string;
  action: "withdraw" | "rollover" | "edit" | null;
  onAction: (mode: "withdraw" | "rollover" | "edit" | null) => void;
  onDelete: () => void;
  debitBanks: { id: string; name: string }[];
  depositAction: ReturnType<typeof useAppState>["depositAction"];
  showAlert: ReturnType<typeof useAppState>["showAlert"];
}

function DepositRow({ view: v, writable, hide, money, action, onAction, onDelete, debitBanks, depositAction, showAlert }: RowProps) {
  const d = v.deposit;
  const soon = v.daysLeft <= DEPOSIT_REMIND_DAYS;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)] sm:items-center">
        <div className="min-w-0">
          <p className="break-words font-medium text-fg">{d.name}</p>
          <p className="truncate text-xs text-fg-muted">
            {d.bank_name} · {d.aro === "none" ? "dicairkan saat jatuh tempo" : ARO_LABEL[d.aro]}
          </p>
        </div>
        <div className="min-w-0 text-right sm:text-left">
          <p className="truncate font-medium tabular-nums text-fg">{money(d.amount)}</p>
          <p className="truncate text-xs text-fg-muted">
            {pctText(d.rate)} p.a. · {d.tenor} bulan
          </p>
        </div>
        <div className="min-w-0">
          <p className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-fg-muted">Jatuh tempo {shortDate(d.maturity_date)}</span>
          </p>
          <Bar value={v.progress} className="mt-1.5 h-1.5" color={v.isDue ? "var(--warning)" : "var(--accent)"} />
          <p className={`mt-1 text-xs ${v.isDue ? "text-warning" : soon ? "text-accent-strong" : "text-fg-muted"}`}>{daysLeftLabel(v.daysLeft)}</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-xs text-fg-muted">Bunga bersih</p>
          <p className="truncate text-sm font-medium tabular-nums text-success">{money(v.isDue ? v.atMaturity.net : v.accruedNet)}</p>
          {!v.isDue && <p className="truncate text-xs tabular-nums text-fg-muted">dari {money(v.atMaturity.net)}</p>}
        </div>
      </div>

      {v.isDue && !action && (
        <div className="mt-3 rounded-xl border border-line-subtle bg-surface-muted/50 p-3 text-sm">
          <p className="text-fg-secondary">
            Sudah jatuh tempo. Pokok + bunga bersih {money(v.finalValue)}.
            {d.aro !== "none" ? " Kalau bank sudah memperpanjang otomatis (ARO), catat perpanjangannya." : " Catat pencairannya kalau uang sudah masuk ke rekening."}
          </p>
          {writable && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={d.aro === "none" ? btnPrimary : btnSecondary} onClick={() => onAction("withdraw")}>
                Cairkan
              </button>
              <button type="button" className={d.aro !== "none" ? btnPrimary : btnSecondary} onClick={() => onAction("rollover")}>
                Perpanjang
              </button>
            </div>
          )}
        </div>
      )}

      {writable && !action && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {!v.isDue && (
            <button type="button" className={btnGhost} onClick={() => onAction("withdraw")}>
              Cairkan lebih awal
            </button>
          )}
          <button type="button" className={btnGhost} onClick={() => onAction("edit")}>
            Ubah
          </button>
          <button type="button" onClick={onDelete} aria-label={`Hapus ${d.name}`} className={iconBtn}>
            <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {action && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            {action === "withdraw" && <WithdrawForm view={v} hide={hide} money={money} debitBanks={debitBanks} depositAction={depositAction} showAlert={showAlert} onDone={() => onAction(null)} />}
            {action === "rollover" && <RolloverForm view={v} money={money} depositAction={depositAction} showAlert={showAlert} onDone={() => onAction(null)} />}
            {action === "edit" && <EditForm deposit={d} depositAction={depositAction} showAlert={showAlert} onDone={() => onAction(null)} />}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

type FormBase = {
  depositAction: RowProps["depositAction"];
  showAlert: RowProps["showAlert"];
  onDone: () => void;
};

function WithdrawForm({ view: v, hide, money, debitBanks, depositAction, showAlert, onDone }: FormBase & { view: DepositView; hide: boolean; money: (v: number) => string; debitBanks: { id: string; name: string }[] }) {
  const d = v.deposit;
  const [date, setDate] = useState(() => (v.isDue ? d.maturity_date : todayYmd()));
  const [interest, setInterest] = useState("");
  const [touched, setTouched] = useState(false);
  const [bankId, setBankId] = useState(d.bank_id);
  const [busy, setBusy] = useState(false);
  const suggested = payoutInterest(d, date);
  const interestValue = touched ? parseNumber(interest) || 0 : suggested;
  const early = daysBetween(date, d.maturity_date) > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (interestValue < 0) return showAlert("Bunga tidak boleh minus.", "error");
    setBusy(true);
    const res = await depositAction({ id: d.id, action: "withdraw", date, interest: interestValue, bankId });
    setBusy(false);
    showAlert(res.message || (res.status === "success" ? "Dicairkan." : "Gagal."), res.status === "success" ? "success" : "error", res.status === "success" ? "Deposito dicairkan" : undefined);
    if (res.status === "success") onDone();
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl border border-line-subtle p-4">
      <h3 className="text-sm font-medium text-fg">Cairkan {d.name}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <span className={labelCls}>Tanggal cair</span>
          <DatePicker value={date} onChange={setDate} />
        </div>
        <div>
          <label htmlFor={`wd-int-${d.id}`} className={labelCls}>
            Bunga bersih diterima
          </label>
          <input
            id={`wd-int-${d.id}`}
            inputMode="decimal"
            value={touched ? interest : hide ? "" : new Intl.NumberFormat("id-ID").format(suggested)}
            onChange={(e) => {
              setTouched(true);
              setInterest(e.target.value);
            }}
            placeholder="Rp 0"
            className={input}
          />
        </div>
        <div>
          <label htmlFor={`wd-bank-${d.id}`} className={labelCls}>
            Masuk ke rekening
          </label>
          <select id={`wd-bank-${d.id}`} value={bankId} onChange={(e) => setBankId(e.target.value)} className={input}>
            {debitBanks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="text-xs text-fg-muted">
        {early
          ? "Dicairkan sebelum jatuh tempo: umumnya bank tidak memberi bunga dan bisa ada penalti. Isi bunga sesuai yang benar-benar diterima."
          : "Bunga dihitung dari tenor penuh setelah pajak. Ubah kalau angka di rekening koran beda."}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-3">
        <p className="text-sm text-fg-secondary">
          Total masuk <span className="font-medium tabular-nums text-fg">{money(d.amount + interestValue)}</span>
        </p>
        <span className="flex gap-2">
          <button type="button" className={btnSecondary} onClick={onDone}>
            Batal
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            {busy ? "Menyimpan..." : "Cairkan"}
          </button>
        </span>
      </div>
    </form>
  );
}

function RolloverForm({ view: v, money, depositAction, showAlert, onDone }: FormBase & { view: DepositView; money: (v: number) => string }) {
  const d = v.deposit;
  const [tenor, setTenor] = useState(d.tenor);
  const [rate, setRate] = useState(toInput(d.rate));
  const [interest, setInterest] = useState(toInput(v.atMaturity.net));
  const [capitalize, setCapitalize] = useState(d.aro === "principal_interest");
  const [busy, setBusy] = useState(false);
  const interestValue = parseNumber(interest) || 0;
  const rateValue = parseNumber(rate);
  const newAmount = capitalize ? d.amount + interestValue : d.amount;
  const newMaturity = addMonthsYmd(d.maturity_date, tenor);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(rateValue > 0)) return showAlert("Isi bunga baru yang valid.", "error");
    setBusy(true);
    const res = await depositAction({ id: d.id, action: "rollover", interest: interestValue, rate: rateValue, tenor, capitalize });
    setBusy(false);
    showAlert(res.message || (res.status === "success" ? "Diperpanjang." : "Gagal."), res.status === "success" ? "success" : "error", res.status === "success" ? "Deposito diperpanjang" : undefined);
    if (res.status === "success") onDone();
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl border border-line-subtle p-4">
      <h3 className="text-sm font-medium text-fg">Perpanjang {d.name}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`ro-int-${d.id}`} className={labelCls}>
            Bunga periode ini (bersih)
          </label>
          <input id={`ro-int-${d.id}`} inputMode="decimal" value={interest} onChange={(e) => setInterest(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor={`ro-tenor-${d.id}`} className={labelCls}>
            Tenor baru
          </label>
          <select id={`ro-tenor-${d.id}`} value={tenor} onChange={(e) => setTenor(Number(e.target.value))} className={input}>
            {[...new Set([...TENOR_OPTIONS, d.tenor])].sort((a, b) => a - b).map((t) => (
              <option key={t} value={t}>
                {t} bulan
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`ro-rate-${d.id}`} className={labelCls}>
            Bunga baru (% p.a.)
          </label>
          <input id={`ro-rate-${d.id}`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className={input} />
        </div>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-fg-secondary">
        <input type="checkbox" checked={capitalize} onChange={(e) => setCapitalize(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
        <span>
          Tambahkan bunga ke pokok
          <span className="block text-xs text-fg-muted">
            {capitalize ? "Bunga tetap tercatat sebagai pemasukan, lalu langsung masuk lagi ke deposito." : `Bunga masuk ke ${d.bank_name}.`}
          </span>
        </span>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-3">
        <p className="text-sm text-fg-secondary">
          Pokok baru <span className="font-medium tabular-nums text-fg">{money(newAmount)}</span>, jatuh tempo {shortDate(newMaturity)}
        </p>
        <span className="flex gap-2">
          <button type="button" className={btnSecondary} onClick={onDone}>
            Batal
          </button>
          <button type="submit" className={btnPrimary} disabled={busy}>
            {busy ? "Menyimpan..." : "Perpanjang"}
          </button>
        </span>
      </div>
    </form>
  );
}

function EditForm({ deposit: d, depositAction, showAlert, onDone }: FormBase & { deposit: DepositRecord }) {
  const [name, setName] = useState(d.name);
  const [aro, setAro] = useState<AroMode>(d.aro);
  const [tax, setTax] = useState(toInput(d.tax_pct));
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = parseNumber(tax);
    if (!name.trim()) return showAlert("Nama wajib diisi.", "error");
    if (!Number.isFinite(t) || t < 0) return showAlert("Pajak bunga tidak valid.", "error");
    setBusy(true);
    const res = await depositAction({ id: d.id, action: "update", name: name.trim(), aro, taxPct: t });
    setBusy(false);
    showAlert(res.message || "Tersimpan.", res.status === "success" ? "success" : "error");
    if (res.status === "success") onDone();
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl border border-line-subtle p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`ed-name-${d.id}`} className={labelCls}>
            Nama
          </label>
          <input id={`ed-name-${d.id}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={input} />
        </div>
        <div>
          <label htmlFor={`ed-aro-${d.id}`} className={labelCls}>
            Saat jatuh tempo
          </label>
          <select id={`ed-aro-${d.id}`} value={aro} onChange={(e) => setAro(e.target.value as AroMode)} className={input}>
            {AROS.map((a) => (
              <option key={a} value={a}>
                {a === "none" ? "Dicairkan" : ARO_LABEL[a]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`ed-tax-${d.id}`} className={labelCls}>
            Pajak bunga (%)
          </label>
          <input id={`ed-tax-${d.id}`} inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} className={input} />
        </div>
      </div>
      <p className="text-xs text-fg-muted">Nominal, bunga, dan tenor tidak bisa diubah. Kalau salah input, hapus lalu catat ulang.</p>
      <div className="flex justify-end gap-2">
        <button type="button" className={btnSecondary} onClick={onDone}>
          Batal
        </button>
        <button type="submit" className={btnPrimary} disabled={busy}>
          {busy ? "Menyimpan..." : "Simpan"}
        </button>
      </div>
    </form>
  );
}
