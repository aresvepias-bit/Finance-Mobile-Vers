// Kelas & helper bersama untuk panel investasi (token Arc).
import { MASKED_AMOUNT } from "@/lib/format";

export const input =
  "h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-fg placeholder:text-fg-muted transition-colors focus:border-accent outline-none disabled:opacity-60";
export const labelCls = "mb-1.5 block text-xs text-fg-secondary";
export const btnSecondary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:bg-surface-muted disabled:opacity-60";
export const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60";
export const btnGhost =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-accent-strong transition-colors hover:bg-accent-subtle disabled:opacity-60";
export const iconBtn = "rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-danger";

/** Angka gaya Indonesia: "1.500.000", "0,0025", juga "0.0025". */
export function parseNumber(raw: string): number {
  const t = raw.trim().replace(/\s|rp/gi, "");
  if (!t) return NaN;
  if (t.includes(",")) return Number(t.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ""));
  return Number(t);
}

/** Angka untuk diisi ulang ke input (desimal pakai koma). */
export const toInput = (v: number) => String(v).replace(".", ",");

export const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${ymd}T00:00:00`));

export function Signed({ value, pct, hide, format }: { value: number; pct?: number | null; hide: boolean; format: (v: number) => string }) {
  const up = value > 0.5;
  const down = value < -0.5;
  return (
    <span className={up ? "text-success" : down ? "text-danger" : "text-fg"}>
      <span className="sr-only">{up ? "Untung " : down ? "Rugi " : ""}</span>
      {hide ? MASKED_AMOUNT : `${up ? "+" : down ? "−" : ""}${format(Math.abs(value))}`}
      {pct != null && <span className="ml-1 text-xs">({hide ? "••%" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`})</span>}
    </span>
  );
}
