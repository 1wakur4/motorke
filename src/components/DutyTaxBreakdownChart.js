"use client";

import { formatPrice } from "@/lib/utils";

const SEGMENTS = [
  { key: "importDuty", label: "Import duty", color: "bg-zinc-300" },
  { key: "excise", label: "Excise", color: "bg-zinc-500" },
  { key: "vat", label: "VAT (16%)", color: "bg-red-500" },
  { key: "idf", label: "IDF", color: "bg-[var(--accent)]" },
  { key: "rdl", label: "RDL", color: "bg-amber-400" },
];

export default function DutyTaxBreakdownChart({ breakdown }) {
  if (!breakdown) return null;

  const rows = SEGMENTS.map(({ key, label, color }) => ({
    key,
    label,
    color,
    value: Math.max(0, Number(breakdown[key]) || 0),
  })).filter((r) => r.value > 0);

  const total = rows.reduce((sum, r) => sum + r.value, 0) || 1;

  return (
    <div aria-label="Tax breakdown chart">
      <p className="duty-label">Tax mix</p>
      <div className="mt-3 flex h-2 w-full overflow-hidden bg-surface-overlay" style={{ borderRadius: 980 }} aria-hidden>
        {rows.map((row) => (
          <div
            key={row.key}
            className={`${row.color} min-w-[2px] transition-all`}
            style={{ width: `${(row.value / total) * 100}%` }}
            title={`${row.label}: ${formatPrice(row.value)}`}
          />
        ))}
      </div>
      <ul className="mt-4 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.key} className="flex items-baseline gap-2.5 text-[0.9375rem]">
            <span className={`${row.color} h-2 w-2 shrink-0 rounded-full`} aria-hidden />
            <span className="text-muted">{row.label}</span>
            <span className="ml-auto font-semibold tabular-nums text-text">{formatPrice(row.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
