"use client";

import { useState } from "react";
import SegmentedControl from "./arc/segmented-control/segmented-control";
import { ImportGojekView } from "./ImportGojekView";
import { StatementImport } from "./import/StatementImport";

const SOURCES = [
  { value: "gojek", label: "Gojek" },
  { value: "statement", label: "Bunga tabungan" },
] as const;
type Source = (typeof SOURCES)[number]["value"];

/** Menu Import data: riwayat Gojek dan bunga tabungan dari e-statement bank. */
export function ImportView() {
  const [source, setSource] = useState<Source>("gojek");
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-medium leading-[var(--leading-display)] tracking-[var(--tracking-display)] text-fg">Import data</h1>
          <p className="mt-1 text-sm text-fg-secondary">
            {source === "gojek" ? "Transaksi dari PDF riwayat Gojek." : "Total bunga tabungan bulanan dari PDF e-statement bank."}
          </p>
        </div>
        <SegmentedControl label="Sumber import" value={source} onValueChange={(v) => setSource(v as Source)} options={SOURCES.map((s) => ({ ...s }))} />
      </header>
      {source === "gojek" ? <ImportGojekView /> : <StatementImport />}
    </div>
  );
}
