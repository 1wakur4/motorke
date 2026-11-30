import { ShieldCheck, RefreshCw, FileCheck2 } from "lucide-react";

/**
 * Methodology as three plain sentences on the page, not a tinted strip:
 * small, muted, and separated by nothing but space.
 */
export default function DutyTrustBar({ lastUpdated = null }) {
  const updatedLabel = lastUpdated
    ? new Date(lastUpdated).toLocaleDateString("en-KE", { month: "long", year: "numeric" })
    : "July 2025 CRSP template";

  const items = [
    {
      icon: ShieldCheck,
      node: (
        <>
          <span className="font-medium text-secondary">KRA Template 2025</span> math: CRSP ÷ 1.25 ÷ (1+duty) ÷
          (1+excise) ÷ 1.16 × depreciation
        </>
      ),
    },
    { icon: RefreshCw, node: <>Rates: {updatedLabel}</> },
    {
      icon: FileCheck2,
      node: <>Indicative — confirm with KRA or your clearing agent before payment</>,
    },
  ];

  return (
    <section aria-label="Trust and methodology" className="duty-note space-y-2.5">
      {items.map(({ icon: Icon, node }, i) => (
        <p key={i} className="flex items-start gap-2.5">
          <Icon className="w-3.5 h-3.5 shrink-0 mt-[3px] text-[var(--accent)]" aria-hidden />
          <span>{node}</span>
        </p>
      ))}
    </section>
  );
}
