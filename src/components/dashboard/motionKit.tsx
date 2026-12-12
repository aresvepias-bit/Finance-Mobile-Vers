"use client";

// Kit gerak dashboard (pola RYODAN-BONOLENOV): presets, angka count-up, bar, donut, kartu KPI.
// Palet tanpa ungu: emerald, sky, amber, rose, blue, slate.

import React, { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion, type Variants } from "framer-motion";
import { ArrowUpRight, BarChart3, type LucideIcon } from "lucide-react";
import { InlineHelp } from "@/components/ui/InlineHelp";

export const panel = "min-w-0 rounded-2xl border border-slate-200/80 bg-white shadow-sm";
export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500";

export type Tone = "emerald" | "sky" | "amber" | "rose" | "blue";
export const accents: Record<Tone, string> = {
  emerald: "#10b981",
  sky: "#0ea5e9",
  amber: "#f59e0b",
  rose: "#f43f5e",
  blue: "#2563eb",
};
export const tones: Record<Tone, string> = {
  emerald: "bg-emerald-50 text-emerald-700",
  sky: "bg-sky-50 text-sky-700",
  amber: "bg-amber-50 text-amber-700",
  rose: "bg-rose-50 text-rose-600",
  blue: "bg-blue-50 text-blue-600",
};
export const palette = ["#10b981", "#0ea5e9", "#f59e0b", "#f43f5e", "#2563eb", "#94a3b8"];

export const clampPct = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));

// ── Motion score ───────────────────────────────────────────────────────────────
export const ease = [0.22, 1, 0.36, 1] as const;
export const rise: Variants = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease } } };
export const slideIn: Variants = { hidden: { opacity: 0, x: 18 }, show: { opacity: 1, x: 0, transition: { duration: 0.45, ease } } };
export const stagger = (gap = 0.07, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
});
export const inView = { initial: "hidden", whileInView: "show", viewport: { once: true, amount: 0.15 } } as const;

/** Angka berjalan dari nilai lama ke nilai baru saat terlihat. Format tetap memegang mode sembunyi nominal. */
export function CountUp({ value, format, round = true }: { value: number; format: (v: number) => string; round?: boolean }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const from = useRef(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (reduce || !seen) return;
    const controls = animate(from.current, value, {
      duration: 1.1,
      ease: "easeOut",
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

/** Bar progres: terisi saat terlihat dan ikut beranimasi bila nilainya berubah. */
export function Bar({
  value,
  color,
  className = "h-1.5",
  track = "bg-slate-100",
  delay = 0,
}: {
  value: number;
  color: string;
  className?: string;
  track?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  return (
    <div ref={ref} className={`${className} overflow-hidden rounded-full ${track}`}>
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={{ width: 0 }}
        animate={{ width: seen ? `${clampPct(value)}%` : 0 }}
        transition={{ duration: 1, delay, ease }}
      />
    </div>
  );
}

export function Ping({ className = "bg-amber-400", dot = "bg-amber-500" }: { className?: string; dot?: string }) {
  return (
    <span aria-hidden="true" className="relative flex size-2.5 shrink-0">
      <span className={`absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping ${className}`} />
      <span className={`relative inline-flex size-2.5 rounded-full ${dot}`} />
    </span>
  );
}

export function Help({ label, tone, children }: { label: string; tone?: "light" | "dark"; children: React.ReactNode }) {
  return (
    <InlineHelp label={`Penjelasan ${label}`} tone={tone}>
      {children}
    </InlineHelp>
  );
}

/** Taruh `group/section` di panel induk supaya ikon miring sedikit saat di-hover. */
export function SectionTitle({
  icon: Icon,
  title,
  subtitle,
  help,
  action,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: React.ReactNode;
  help?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-transform duration-300 group-hover/section:-rotate-6 group-hover/section:scale-105">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {help && <Help label={title}>{help}</Help>}
          </div>
          {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function DetailButton({ onClick, children = "Lihat detail" }: { onClick: () => void; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group/link inline-flex shrink-0 items-center gap-1 rounded-lg text-xs font-semibold text-emerald-700 hover:text-emerald-900 ${focus}`}
    >
      {children}
      <ArrowUpRight className="size-3.5 transition-transform group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5" />
    </button>
  );
}

export function Empty({ children = "Belum ada data untuk ditampilkan." }: { children?: React.ReactNode }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 px-5 py-8 text-center">
      <motion.span animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
        <BarChart3 className="size-6 text-slate-300" />
      </motion.span>
      <p className="max-w-xs text-xs leading-relaxed text-slate-500">{children}</p>
    </div>
  );
}

/** Kartu KPI. Harus berada di dalam induk ber-variants `stagger()` supaya masuk berurutan. */
export function MetricCard({
  icon: Icon,
  tone,
  label,
  value,
  description,
  help,
  onOpen,
  footer,
  progress,
  progressLabel,
  progressText,
}: {
  icon: LucideIcon;
  tone: Tone;
  label: string;
  value: React.ReactNode;
  description: React.ReactNode;
  help: React.ReactNode;
  onOpen: () => void;
  footer?: React.ReactNode;
  progress?: number;
  progressLabel?: string;
  progressText?: string;
}) {
  const accent = accents[tone];
  return (
    <motion.article
      variants={rise}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className={`${panel} group relative flex flex-col overflow-hidden p-5 transition-shadow duration-300 hover:shadow-lg hover:shadow-slate-200/60`}
    >
      <motion.span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-0.5 origin-left"
        style={{ backgroundColor: accent }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.8, delay: 0.35, ease }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
        style={{ backgroundColor: `${accent}26` }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <span className={`flex size-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 ${tones[tone]}`}>
          <Icon className="size-5" />
        </span>
        <Help label={label}>{help}</Help>
      </div>
      <button type="button" onClick={onOpen} className={`relative mt-4 block w-full rounded-lg text-left ${focus}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-slate-500">{label}</h3>
          <ArrowUpRight className="size-4 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
        <p className="mt-1.5 truncate text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">{value}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{description}</p>
        {progressLabel && (
          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>{progressLabel}</span>
              <span className="font-semibold tabular-nums text-slate-600">{progressText}</span>
            </div>
            <Bar value={progress ?? 0} color={accent} className="h-1" delay={0.4} />
          </div>
        )}
      </button>
      {footer && (
        <div className="relative mt-4 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">{footer}</div>
      )}
    </motion.article>
  );
}

export function StatRow({
  label,
  value,
  tone = "text-slate-900",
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
      <div className={`flex items-center gap-1 text-xs ${strong ? "font-semibold text-slate-700" : "text-slate-500"}`}>
        {label}
        {help && <Help label={typeof label === "string" ? label : "baris ini"}>{help}</Help>}
      </div>
      <span className={`break-words tabular-nums ${strong ? "text-base font-semibold" : "text-sm font-semibold"} ${tone}`}>{value}</span>
    </motion.div>
  );
}

export function StatList({ children }: { children: React.ReactNode }) {
  return (
    <motion.div variants={stagger(0.06)} {...inView} className="divide-y divide-slate-100">
      {children}
    </motion.div>
  );
}

/** Donut SVG: tiap irisan tergambar melingkar searah jarum jam mulai dari jam 12. */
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
  /** Irisan yang disorot: lebih tebal, irisan lain diredupkan */
  activeIndex?: number | null;
  onHover?: (index: number | null) => void;
  onSelect?: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  // Sisakan ruang untuk irisan aktif yang menebal
  const r = (size - thickness) / 2 - (onHover || onSelect ? 4 : 0);
  const c = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0);
  const interactive = !!(onHover || onSelect);
  const gap = slices.length > 1 ? 2 : 0;
  let offset = 0;

  return (
    <div ref={ref} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" role="img" aria-label={slices.map((s) => s.label).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={thickness} />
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
                  strokeWidth: activeIndex === i ? thickness + 8 : thickness,
                  opacity: activeIndex == null || activeIndex === i ? 1 : 0.3,
                }}
                transition={{
                  strokeDasharray: { duration: 0.9, delay: 0.25 + Math.min(i, 8) * 0.12, ease },
                  strokeWidth: { duration: 0.25, ease },
                  opacity: { duration: 0.25 },
                }}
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

/** Cincin skor tunggal (0–100). */
export function Ring({ value, color, size = 96, thickness = 9, children }: { value: number; color: string; size?: number; thickness?: number; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const r = (size - thickness) / 2;
  return (
    <div ref={ref} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={thickness} />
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
          transition={{ duration: 1.1, delay: 0.2, ease }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
