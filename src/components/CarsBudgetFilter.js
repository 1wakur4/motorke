"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/* Each cluster carries the price-band slug(s) that cover it, so the chip can
   show how many cars are actually in it — Peach puts "1,087 Cars" inside the
   pill and it is the single most useful piece of feedback on a filter. */
const CLUSTERS = [
  { label: "Under 500K", min: "", max: "500000", bands: [] },
  { label: "Under 1M", min: "", max: "1000000", bands: ["under-1m"] },
  { label: "1M – 2M", min: "1000000", max: "2000000", bands: ["1m-to-2m"] },
  { label: "2M – 5M", min: "2000000", max: "5000000", bands: ["2m-to-3m", "3m-to-5m"] },
  { label: "5M – 8M", min: "5000000", max: "8000000", bands: ["5m-to-8m"] },
  { label: "Above 5M", min: "5000000", max: "", bands: ["above-5m"] },
];

function BudgetFilterInner({ priceBands, total }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const minPrice = searchParams.get("minPrice") || "";
  const maxPrice = searchParams.get("maxPrice") || "";

  const active = CLUSTERS.findIndex((c) => c.min === minPrice && c.max === maxPrice);
  // Band counts come from the same aggregate the SEO hub pages use, so a chip
  // never advertises a number the result list can't match.
  const bandCount = (c) => (c.bands || []).reduce((n, slug) => n + (priceBands?.[slug] ?? 0), 0);

  function apply(cluster) {
    const p = new URLSearchParams(searchParams.toString());
    if (cluster.min) p.set("minPrice", cluster.min);
    else p.delete("minPrice");
    if (cluster.max) p.set("maxPrice", cluster.max);
    else p.delete("maxPrice");
    p.delete("page");
    const q = p.toString();
    router.push(q ? `/cars?${q}` : "/cars");
  }

  const chip = (label, isActive, onClick, count) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      className="mk-pill !h-8 !text-[11.5px]"
    >
      {label}
      {count > 0 && <span className="mk-count">{count.toLocaleString("en-KE")}</span>}
    </button>
  );

  return (
    <div className="mb-4">
      <p className="mb-1.5 text-[11px] font-black uppercase tracking-widest text-dim">
        Budget
      </p>
      <div className="mk-seg flex-wrap !gap-y-1.5">
        {chip("All budgets", active === -1, () => apply({ min: "", max: "" }), total)}
        {CLUSTERS.map((c, i) =>
          chip(c.label, active === i, () => apply(c), bandCount(c))
        )}
      </div>
    </div>
  );
}

export default function CarsBudgetFilter({ priceBands, total }) {
  return (
    <Suspense fallback={<div className="mb-4 h-10" />}>
      <BudgetFilterInner priceBands={priceBands} total={total} />
    </Suspense>
  );
}