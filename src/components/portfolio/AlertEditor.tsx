"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useAppState } from "@/hooks/useAppState";
import { MASKED_AMOUNT } from "@/lib/format";
import { ALERT_LABEL, checkAlert, formatUnitPrice, isPriceAlert, type AlertType, type Holding, type InvestmentKind } from "@/lib/investments";
import { InlineHelp } from "@/components/ui/InlineHelp";
import { btnGhost, btnSecondary, iconBtn, input, labelCls, parseNumber, toInput } from "./shared";

const TYPES: AlertType[] = ["price_below", "price_above", "day_move", "pl_below", "pl_above"];

const typeLabel = (t: AlertType, kind: InvestmentKind) => (t === "day_move" && kind === "crypto" ? "Gerak 24 jam minimal" : ALERT_LABEL[t]);

const TONE_TEXT = { success: "text-success", warning: "text-warning", info: "text-fg-muted" } as const;

/** Daftar & form alert harga untuk satu aset. Dicek ulang setiap harga diperbarui; yang terpenuhi muncul di lonceng. */
export function AlertEditor({ holding: h, kind, writable, hide }: { holding: Holding; kind: InvestmentKind; writable: boolean; hide: boolean }) {
  const { savePriceAlert, deletePriceAlert, showAlert, showConfirm } = useAppState();
  const [type, setType] = useState<AlertType>("price_below");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const alerts = h.asset.alerts ?? [];
  const dayWord = kind === "crypto" ? "dalam 24 jam" : "hari ini";

  const valueText = (t: AlertType, v: number) => (hide ? (isPriceAlert(t) ? MASKED_AMOUNT : "••%") : isPriceAlert(t) ? formatUnitPrice(v) : `${toInput(v)}%`);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = parseNumber(value);
    if (!Number.isFinite(v) || v <= 0) return showAlert(isPriceAlert(type) ? "Isi harga target yang valid." : "Isi persen yang valid, misal 5.", "error");
    setBusy(true);
    const res = await savePriceAlert({ assetId: h.asset.id, type, value: v });
    setBusy(false);
    if (res.status !== "success") return showAlert(res.message || "Gagal menyimpan alert.", "error");
    setValue("");
    showAlert(res.message || "Alert tersimpan.", "success");
  };

  const toggle = async (id: string, active: boolean) => {
    const res = await savePriceAlert({ id, active });
    if (res.status !== "success") showAlert(res.message || "Gagal mengubah alert.", "error");
  };

  const remove = (id: string, label: string) =>
    showConfirm(
      `Hapus alert "${label}"?`,
      async () => {
        const res = await deletePriceAlert(id);
        showAlert(res.message || (res.status === "success" ? "Dihapus." : "Gagal menghapus."), res.status === "success" ? "success" : "error");
      },
      { title: `Hapus alert ${h.asset.symbol}`, type: "danger" }
    );

  // Isi cepat: harga sekarang sebagai titik awal target
  const suggest = (t: AlertType) => {
    if (!isPriceAlert(t) || h.price == null) return "";
    const step = t === "price_below" ? 0.95 : 1.1;
    const p = h.price * step;
    return toInput(p >= 1000 ? Math.round(p) : Number(p.toPrecision(4)));
  };

  return (
    <div className="mt-4">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-fg">
        Alert harga
        <InlineHelp label="Alert harga">
          Dicek setiap harga diperbarui (otomatis saat aplikasi dibuka, atau tombol Perbarui harga). Alert yang terpenuhi muncul di lonceng notifikasi, sekali per hari.
        </InlineHelp>
      </h3>
      {alerts.length > 0 ? (
        <ul className="mt-1 divide-y divide-line-subtle">
          {alerts.map((al) => {
            const label = `${typeLabel(al.type, kind)} ${valueText(al.type, al.value)}`;
            const check = checkAlert(al, h, dayWord);
            return (
              <li key={al.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className={`truncate ${al.active ? "text-fg" : "text-fg-muted line-through"}`}>{label}</p>
                  <p className={`truncate text-xs ${al.active && check.triggered ? TONE_TEXT[check.tone] : "text-fg-muted"}`}>
                    {!al.active ? "Dimatikan" : hide ? (check.triggered ? "Terpenuhi" : "Belum terpenuhi") : check.triggered ? `Terpenuhi: ${check.message}` : check.message || "Belum terpenuhi"}
                  </p>
                </div>
                {writable && (
                  <span className="flex shrink-0 items-center gap-1">
                    <button type="button" className={btnGhost} onClick={() => toggle(al.id, !al.active)}>
                      {al.active ? "Matikan" : "Nyalakan"}
                    </button>
                    <button type="button" onClick={() => remove(al.id, label)} aria-label={`Hapus alert ${label}`} className={iconBtn}>
                      <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-fg-muted">Belum ada alert untuk {h.asset.symbol}.</p>
      )}

      {writable && (
        <form onSubmit={add} className="mt-2 flex flex-wrap items-end gap-2">
          <div className="min-w-44 flex-1">
            <label htmlFor={`alert-type-${h.asset.id}`} className={labelCls}>
              Kirim notifikasi saat
            </label>
            <select
              id={`alert-type-${h.asset.id}`}
              value={type}
              onChange={(e) => {
                const t = e.target.value as AlertType;
                setType(t);
                setValue(suggest(t));
              }}
              className={input}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t, kind)}
                </option>
              ))}
            </select>
          </div>
          <div className="w-36">
            <label htmlFor={`alert-value-${h.asset.id}`} className={labelCls}>
              {isPriceAlert(type) ? "Harga target" : "Persen"}
            </label>
            <input
              id={`alert-value-${h.asset.id}`}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onFocus={() => !value && setValue(suggest(type))}
              placeholder={isPriceAlert(type) ? "Rp 0" : "5"}
              className={input}
            />
          </div>
          <button type="submit" disabled={busy} className={btnSecondary}>
            {busy ? "Menyimpan..." : "Tambah alert"}
          </button>
        </form>
      )}
    </div>
  );
}
