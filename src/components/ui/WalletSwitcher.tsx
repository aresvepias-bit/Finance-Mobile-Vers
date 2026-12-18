"use client";

import React from "react";
import { useAppState } from "@/hooks/useAppState";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";

/** Pilih dompet (Semua / Pribadi / Kontrakan / ...) memakai segmented-control Arc. Tidak tampil bila hanya ada satu dompet. */
export function WalletSwitcher({ className = "" }: { className?: string }) {
  const { wallets, walletFilter, setWalletFilter } = useAppState();
  if (wallets.length < 2) return null;

  return (
    <SegmentedControl
      label="Pilih dompet"
      className={className}
      value={walletFilter}
      onValueChange={setWalletFilter}
      options={["all", ...wallets].map((w) => ({ value: w, label: w === "all" ? "Semua dompet" : w }))}
    />
  );
}
