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
      ? "text-white/60 hover:bg-white/10 hover:text-white"
      : "text-fg-muted hover:bg-surface-muted hover:text-fg";

  return (
    <Tooltip.Provider delay={150}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger
          type="button"
          aria-label={label}
          onClick={() => setOpen(true)}
          className={`inline-flex size-6 shrink-0 items-center justify-center rounded-lg transition-colors ${trigger}`}
        >
          <Info className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="top" align="start" sideOffset={8} className="z-[110]">
            <Tooltip.Popup className="max-w-[min(320px,calc(100vw-32px))] rounded-2xl border border-line bg-surface-raised px-4 py-3 text-left text-sm font-normal text-fg-secondary shadow-xl outline-none">
              {children}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
