"use client";

import React, { useState } from "react";
import { Info } from "lucide-react";
import { Tooltip } from "@base-ui/react/tooltip";

/** Ikon (i) kecil yang membuka penjelasan. Dirender lewat Portal, jadi aman di kartu overflow-hidden. */
export function InlineHelp({
  label = "Lihat penjelasan",
  tone = "light",
  children,
}: {
  label?: string;
  tone?: "light" | "dark";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger =
    tone === "dark"
      ? "text-white/50 hover:bg-white/10 hover:text-white"
      : "text-slate-400 hover:bg-emerald-50 hover:text-emerald-700";

  return (
    <Tooltip.Provider delay={150}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger
          type="button"
          aria-label={label}
          onClick={() => setOpen(true)}
          className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500 ${trigger}`}
        >
          <Info className="size-3.5" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="top" align="start" sideOffset={8} className="z-[110]">
            <Tooltip.Popup className="max-w-[min(320px,calc(100vw-32px))] rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-left text-xs font-normal leading-relaxed text-slate-100 shadow-xl outline-none">
              {children}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
