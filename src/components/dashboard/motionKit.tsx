"use client";

// Kit dashboard gaya HISOKA-ARC (uiarc.dev): permukaan netral, border 1px tanpa bayangan, bobot 400/500,
// aksen hanya untuk progres & data yang ditonjolkan, warna status hanya untuk status (selalu dengan label).
// Gerak memakai token Arc (components/arc/lib/motion-tokens) dan menghormati prefers-reduced-motion.

import React, { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion, type Variants } from "framer-motion";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { InlineHelp } from "@/components/ui/InlineHelp";
import { motionTokens } from "@/components/arc/lib/motion-tokens";

export const panel = "min-w-0 rounded-3xl border border-line bg-surface";
/** Fokus keyboard sudah digambar oleh foundation.css Arc; dibiarkan kosong agar pemanggil lama tetap jalan. */
export const focus = "";

export type Tone = "emerald" | "sky" | "amber" | "rose" | "blue";
/** Warna isi bar/cincin per makna: sukses, info, peringatan, bahaya, dan aksen. */
export const accents: Record<Tone, string> = {
  emerald: "var(--success)",
  sky: "var(--info)",
  amber: "var(--warning)",
  rose: "var(--danger)",
  blue: "var(--accent)",
};
export const tones: Record<Tone, string> = {
  emerald: "bg-[color-mix(in_oklab,var(--success)_12%,transparent)] text-success",
  sky: "bg-[color-mix(in_oklab,var(--info)_12%,transparent)] text-info",
  amber: "bg-[color-mix(in_oklab,var(--warning)_14%,transparent)] text-warning",
  rose: "bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] text-danger",
  blue: "bg-accent-subtle text-accent-strong",
};
/** Seri grafik Arc (seri 1 = aksen), lalu abu netral untuk "lainnya". */
export const palette = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--tone-sky)", "var(--border-strong)"];

export const clampPct = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));

// ── Gerak (token Arc) ─────────────────────────────────────────────────────────
export const ease = motionTokens.ease.enter as unknown as [number, number, number, number];
export const rise: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: motionTokens.duration.considered, ease } },
};
export const slideIn: Variants = {
  hidden: { opacity: 0, x: 6 },
  show: { opacity: 1, x: 0, transition: { duration: motionTokens.duration.standard, ease } },
};
export const stagger = (gap: number = motionTokens.stagger.item, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: Math.min(gap, 0.05), delayChildren: delay } },
});
export const inView = { initial: "hidden", whileInView: "show", viewport: { once: true, amount: 0.15 } } as const;

/** Angka bergulir dari nilai lama ke baru saat terlihat. `format` tetap memegang mode sembunyi nominal. */
export function CountUp({ value, format, round = true }: { value: number; format: (v: number) => string; round?: boolean }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const from = useRef(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (reduce || !seen) return;
    const controls = animate(from.current, value, {
      duration: 0.6,
      ease,
      onUpdate: (v) => {
        from.current = v;
        setDisplay(v);
      },
    });
    return () => controls.stop();
  }, [value, reduce, seen]);

  const shown = reduce ? value : round ? Math.round(display) : display;
  return <span ref={ref}>{format(shown)}</span>;
}

/** Bar progres: terisi saat terlihat (transform, bukan lebar) dan ikut bergerak bila nilainya berubah. */
export function Bar({
  value,
  color = "var(--accent)",
  className = "h-1.5",
  track = "bg-surface-muted",
  trackColor,
  delay = 0,
}: {
  value: number;
  color?: string;
  className?: string;
  track?: string;
  trackColor?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  const reduce = useReducedMotion();
  return (
    <div ref={ref} className={`${className} overflow-hidden rounded-full ${trackColor ? "" : track}`} style={trackColor ? { backgroundColor: trackColor } : undefined}>
      <motion.div
        className="h-full origin-left rounded-full"
        style={{ backgroundColor: color }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: seen ? clampPct(value) / 100 : 0 }}
        transition={reduce ? { duration: 0 } : { ...motionTokens.spring.smooth, delay }}
      />
    </div>
  );
}

/** Titik status (statis). Arc: tidak ada animasi terus-menerus; label tetap wajib di sebelahnya. */
export function Ping({ className = "bg-warning" }: { className?: string; dot?: string }) {
  const color = className.includes("rose") || className.includes("danger") ? "bg-danger" : className.includes("emerald") || className.includes("success") ? "bg-success" : "bg-warning";
  return <span aria-hidden="true" className={`inline-flex size-2 shrink-0 rounded-full ${color}`} />;
}

export function Help({ label, tone, children }: { label: string; tone?: "light" | "dark"; children: React.ReactNode }) {
  return (
    <InlineHelp label={`Penjelasan ${label}`} tone={tone}>
      {children}
    </InlineHelp>
  );
}

/** Judul panel: teks saja (Arc: tidak ada ikon di dalam kotak). `icon` dibiarkan untuk kompatibilitas. */
export function SectionTitle({
  title,
  subtitle,
  help,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: React.ReactNode;
  help?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <h2 className="text-base font-medium text-fg">{title}</h2>
          {help && <Help label={title}>{help}</Help>}
        </div>
        {subtitle && <p className="mt-0.5 text-sm text-fg-secondary">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Tautan ke menu lain. Label berupa kata kerja + objek, mis. "Buka budget". */
export function DetailButton({ onClick, children = "Lihat detail" }: { onClick: () => void; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent-strong transition-colors hover:bg-accent-subtle"
    >
      {children}
      <ArrowUpRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

/** Keadaan kosong: satu kalimat penjelasan dan (opsional) satu langkah berikutnya. */
export function Empty({ children = "Belum ada data untuk ditampilkan.", action }: { children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-5 py-8 text-center">
      <p className="max-w-xs text-sm text-fg-secondary">{children}</p>
      {action}
    </div>
  );
}

/** Kartu KPI: label, angka, konteks, progres, dan baris ringkas. Seluruh kartu membuka menu terkait. */
export function MetricCard({
  tone,
  label,
  value,
  description,
  help,
  onOpen,
  openLabel,
  footer,
  progress,
  progressLabel,
  progressText,
  hue = "var(--accent)",
}: {
  icon?: LucideIcon;
  tone: Tone;
  /** Warna identitas kartu (token CSS), dipakai tipis di latar, tepi, strip & bar. */
  hue?: string;
  label: string;
  value: React.ReactNode;
  description: React.ReactNode;
  help: React.ReactNode;
  onOpen: () => void;
  openLabel?: string;
  footer?: React.ReactNode;
  progress?: number;
  progressLabel?: string;
  progressText?: string;
}) {
  return (
    <motion.article
      variants={rise}
      className="relative flex min-w-0 flex-col overflow-hidden rounded-3xl border p-5"
      style={{
        background: `color-mix(in oklab, ${hue} 9%, var(--surface))`,
        borderColor: `color-mix(in oklab, ${hue} 28%, var(--border))`,
      }}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ background: hue }} />
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium" style={{ color: `color-mix(in oklab, ${hue} 70%, var(--foreground))` }}>
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: hue }} />
          {label}
        </h3>
        <Help label={label}>{help}</Help>
      </div>
      <p className="mt-1 truncate text-2xl font-medium tracking-tight text-fg tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-fg-muted">{description}</p>
      {progressLabel && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-fg-muted">
            <span>{progressLabel}</span>
            <span className="font-medium tabular-nums text-fg-secondary">{progressText}</span>
          </div>
          <Bar value={progress ?? 0} color={tone === "rose" || tone === "amber" ? accents[tone] : hue} className="h-1.5" trackColor={`color-mix(in oklab, ${hue} 16%, var(--surface))`} delay={0.1} />
        </div>
      )}
      {footer && (
        <div
          className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t pt-3 text-xs text-fg-muted"
          style={{ borderColor: `color-mix(in oklab, ${hue} 20%, var(--border))` }}
        >
          {footer}
        </div>
      )}
      <button
        type="button"
        onClick={onOpen}
        className="mt-3 inline-flex min-h-9 items-center gap-1 self-start rounded-xl px-2 -ml-2 text-sm font-medium text-accent-strong transition-colors hover:bg-accent-subtle"
      >
        {openLabel ?? `Buka ${label.toLowerCase()}`}
        <ArrowUpRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </motion.article>
  );
}

export function StatRow({
  label,
  value,
  tone = "text-fg",
  help,
  strong,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  tone?: string;
  help?: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <motion.div variants={rise} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
      <div className={`flex items-center gap-1 text-sm ${strong ? "font-medium text-fg" : "text-fg-secondary"}`}>
        {label}
        {help && <Help label={typeof label === "string" ? label : "baris ini"}>{help}</Help>}
      </div>
      <span className={`break-words tabular-nums ${strong ? "text-lg" : "text-sm"} font-medium ${tone}`}>{value}</span>
    </motion.div>
  );
}

export function StatList({ children }: { children: React.ReactNode }) {
  return (
    <motion.div variants={stagger()} {...inView} className="divide-y divide-line-subtle">
      {children}
    </motion.div>
  );
}

/** Donut SVG: irisan tergambar searah jarum jam dari jam 12; irisan aktif menebal, lainnya meredup. */
export function Donut({
  slices,
  size = 176,
  thickness = 18,
  children,
  activeIndex = null,
  onHover,
  onSelect,
}: {
  slices: { value: number; color: string; label: string }[];
  size?: number;
  thickness?: number;
  children?: React.ReactNode;
  activeIndex?: number | null;
  onHover?: (index: number | null) => void;
  onSelect?: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const r = (size - thickness) / 2 - (onHover || onSelect ? 4 : 0);
  const c = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0);
  const interactive = !!(onHover || onSelect);
  const gap = slices.length > 1 ? 2 : 0;
  let offset = 0;

  return (
    <div ref={ref} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" role="img" aria-label={slices.map((s) => s.label).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-muted)" strokeWidth={thickness} />
        {total > 0 &&
          slices.map((slice, i) => {
            const len = Math.max(0, (slice.value / total) * c - gap);
            const start = offset;
            offset += (slice.value / total) * c;
            return (
              <motion.circle
                key={slice.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={slice.color}
                strokeLinecap="butt"
                strokeDashoffset={-start}
                initial={{ strokeDasharray: `0 ${c}`, strokeWidth: thickness, opacity: 1 }}
                animate={{
                  strokeDasharray: seen ? `${len} ${c}` : `0 ${c}`,
                  strokeWidth: activeIndex === i ? thickness + 6 : thickness,
                  opacity: activeIndex == null || activeIndex === i ? 1 : 0.35,
                }}
                transition={
                  reduce
                    ? { duration: 0 }
                    : {
                        strokeDasharray: { duration: motionTokens.duration.considered * 2, delay: Math.min(i, 8) * motionTokens.stagger.item, ease },
                        strokeWidth: motionTokens.spring.snappy,
                        opacity: { duration: motionTokens.duration.fast },
                      }
                }
                className={interactive ? "cursor-pointer" : undefined}
                onMouseEnter={onHover ? () => onHover(i) : undefined}
                onMouseLeave={onHover ? () => onHover(null) : undefined}
                onClick={onSelect ? () => onSelect(i) : undefined}
              />
            );
          })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/** Cincin skor tunggal (0 sampai 100). */
export function Ring({ value, color, size = 88, thickness = 8, children }: { value: number; color: string; size?: number; thickness?: number; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const r = (size - thickness) / 2;
  return (
    <div ref={ref} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-muted)" strokeWidth={thickness} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: seen ? clampPct(value) / 100 : 0 }}
          transition={reduce ? { duration: 0 } : { ...motionTokens.spring.smooth, visualDuration: motionTokens.duration.considered * 2 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
