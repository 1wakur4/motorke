import { ShieldCheck, RefreshCw, FileCheck2 } from "lucide-react";

/** Compact one-line methodology strip, not three competing cards. */
export default function DutyTrustBar({ lastUpdated = null }) {
  const updatedLabel = lastUpdated
    ? new Date(lastUpdated).toLocaleDateString("en-KE", { month: "long", year: "numeric" })
    : "July 2025 CRSP template";

  return (
    <section
      className="flex flex-wrap items-center gap-x-6 gap-y-2 border border-border bg-surface-hover px-4 py-3 text-[11px] text-muted"
      style={{ borderRadius: "var(--radius)" }}
      aria-label="Trust and methodology"
    >
      <span className="inline-flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden />
        <span className="font-semibold text-secondary">KRA TEMPLATE 2025</span> math: CRSP ÷ 1.25 ÷ (1+duty) ÷
        (1+excise) ÷ 1.16 × depreciation
      </span>
      <span className="inline-flex items-center gap-1.5">
        <RefreshCw className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden />
        Rates: {updatedLabel}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden />
        Indicative — confirm with KRA or your clearing agent before payment
      </span>
    </section>
  );
}
