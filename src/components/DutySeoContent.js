import Link from "next/link";

/**
 * Reference copy for search engines and curious buyers, collapsed so it never
 * competes with the calculator. Numbers match KRA's July-2025 CRSP template
 * (the same math the calculator runs).
 */
const SECTIONS = [
  {
    title: "How the customs value is derived from CRSP",
    body:
      "KRA does not tax the CRSP directly. It works backwards from the CRSP of a comparable new car: " +
      "customs value = CRSP × (1 − depreciation by age) ÷ 1.25 (a 25% mark-up) ÷ (1 + import duty rate) ÷ " +
      "(1 + excise rate) ÷ 1.16 (16% VAT). Depreciation runs from 0% for under-1-year-old cars up to 65% at " +
      "7–8 years. This is why an 8-year-old car pays roughly a third of what a new one would.",
  },
  {
    title: "The tax stack, in order",
    body:
      "Import duty 35% of customs value (25% for fully electric), excise duty on (customs value + import duty) " +
      "at 20% for engines up to 1500cc, 25% above that, 35% for petrol above 3000cc and diesel above 2500cc " +
      "(10% for electric), VAT 16% on the compounded stack, IDF 2.5% and railway levy (RDL) 2% of customs value. " +
      "CRSP is a tax benchmark only — you never pay it to a seller.",
  },
  {
    title: "The 8-year import rule",
    body:
      "Kenya will not register used imports older than eight years from first registration, so in 2026 you need a " +
      "model year 2018 or newer. Confirm the first-registration month on the logbook with NTSA or your clearing " +
      "agent before shipping — the rule is applied from registration date, not calendar year alone.",
  },
  {
    title: "From estimate to ownership",
    body:
      "Add what you actually paid overseas (and optionally real freight) to see an all-in landed figure. Every " +
      "estimate links to matching verified stock on BIDGARI, and you can send the breakdown to our team for an " +
      "official clearing quote. Note KRA's used-vehicle CRSP valuation is under court challenge; final assessment " +
      "is always KRA's.",
  },
];

export default function DutySeoContent() {
  return (
    <section className="mt-4 pt-6 border-t border-border" aria-labelledby="duty-seo-heading">
      <h2 id="duty-seo-heading" className="text-base sm:text-lg font-bold text-text mb-1 tracking-tight">
        How Kenya vehicle import duty works
      </h2>
      <p className="text-xs text-muted mb-4 max-w-2xl">
        Short reference on the July-2025 KRA CRSP template. For official figures, confirm with KRA or your clearing agent.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SECTIONS.map((section) => (
          <details
            key={section.title}
            className="group px-4 py-3 bg-surface-hover border border-border rounded-xl"
          >
            <summary className="cursor-pointer list-none text-sm font-bold text-text flex items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
              {section.title}
              <span aria-hidden className="text-muted group-open:rotate-90 transition-transform">›</span>
            </summary>
            <p className="text-[13px] text-muted leading-relaxed mt-2">{section.body}</p>
          </details>
        ))}
      </div>
      <p className="mt-5 text-sm">
        <Link
          href="/cars"
          className="font-bold uppercase tracking-widest text-[10px] text-[var(--accent)] hover:opacity-80"
        >
          Browse verified cars for sale →
        </Link>
      </p>
    </section>
  );
}
