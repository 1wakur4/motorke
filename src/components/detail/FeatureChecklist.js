"use client";

// src/components/detail/FeatureChecklist.js
// Equipment as C&B lists options: a plain multi-column list under a hairline
// heading, not a bordered card of green ticks. Long lists collapse behind one
// text link so the block stays the size of the car's actual equipment.
import { useState } from "react";
import { Check } from "lucide-react";
import { buildFeatureItems } from "@/lib/car-detail-fields";

const INITIAL = 9;

export default function FeatureChecklist({ car, title = "Features", limit = 24 }) {
  const [showAll, setShowAll] = useState(false);
  const items = buildFeatureItems(car, limit);
  if (items.length === 0) return null;

  const visible = showAll ? items : items.slice(0, INITIAL);
  const hidden = items.length - INITIAL;

  return (
    <section aria-labelledby="listing-features-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[var(--border-strong)] pb-2.5">
        <h2 id="listing-features-heading" className="text-[17px] font-bold tracking-tight text-text">
          {title}
        </h2>
        {hidden > 0 && !showAll ? (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="text-[13px] font-medium text-[var(--accent)] hover:underline"
          >
            Show all {items.length}
          </button>
        ) : null}
      </div>

      <ul className="grid grid-cols-1 gap-x-10 gap-y-2.5 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((feature, i) => (
          <li
            key={`${feature}-${i}`}
            className="flex min-w-0 items-start gap-2 text-[13.5px] leading-snug text-[var(--text-secondary)]"
          >
            <Check
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
              strokeWidth={2.5}
              aria-hidden
            />
            <span className="min-w-0 break-words">{feature}</span>
          </li>
        ))}
      </ul>

      {hidden > 0 && showAll ? (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="mt-3 text-[13px] font-medium text-[var(--text-muted)] hover:text-text"
        >
          Show fewer
        </button>
      ) : null}
    </section>
  );
}
