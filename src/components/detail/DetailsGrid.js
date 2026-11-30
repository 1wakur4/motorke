"use client";

// src/components/detail/DetailsGrid.js
// C&B's spec block: label left, value right, a hairline between rows, two
// columns on a wide screen. No card around it and no uppercase micro-labels —
// the table is the content here, so it reads as text on the page rather than
// as a panel of green badges. Secondary rows stay behind one text link so a
// sparse listing does not open as a wall of "—".
import { useState } from "react";
import { buildDetailFieldRows } from "@/lib/car-detail-fields";

function SpecTable({ rows }) {
  return (
    <dl className="grid gap-x-10 sm:grid-cols-2">
      {rows.map((row, i) => (
        <div
          key={`${row.label}-${i}`}
          className="flex items-baseline justify-between gap-6 border-b border-border py-3 last:border-b-0"
        >
          <dt className="shrink-0 text-[13px] text-[var(--text-muted)]">{row.label}</dt>
          <dd className="min-w-0 break-words text-right text-[14px] font-medium text-text">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function DetailsGrid({ car, title = "Specifications" }) {
  const [showAll, setShowAll] = useState(false);
  const { primary, secondary } = buildDetailFieldRows(car);
  const rows = showAll ? [...primary, ...secondary] : primary;

  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="listing-spec-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[var(--border-strong)] pb-2.5">
        <h2 id="listing-spec-heading" className="text-[17px] font-bold tracking-tight text-text">
          {title}
        </h2>
        {!showAll && secondary.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="text-[13px] font-medium text-[var(--accent)] hover:underline"
          >
            Show all {primary.length + secondary.length}
          </button>
        ) : null}
      </div>

      <div className="mt-0.5">
        <SpecTable rows={rows} />
      </div>

      {showAll && secondary.length > 0 ? (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="mt-2 text-[13px] font-medium text-[var(--text-muted)] hover:text-text"
        >
          Show fewer
        </button>
      ) : null}
    </section>
  );
}
