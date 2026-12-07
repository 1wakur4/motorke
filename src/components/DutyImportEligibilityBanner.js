import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";

/**
 * Eligibility reads as a sentence next to the result, not as a bordered panel:
 * icon + statement + one line of detail, tinted by status.
 */
export default function DutyImportEligibilityBanner({ eligibility, compact = false }) {
  if (!eligibility) return null;

  const { status, message, oldestImportableYear } = eligibility;

  if (status === "eligible") {
    if (compact) return null;
    return (
      <div className="flex gap-2.5 text-[0.9375rem]" role="status">
        <CheckCircle2 className="w-[18px] h-[18px] shrink-0 mt-0.5 text-[var(--accent)]" aria-hidden />
        <p className="max-w-2xl leading-relaxed">
          <span className="font-medium text-[var(--accent)]">Eligible to import (8-year rule).</span>{" "}
          <span className="text-muted">{message}</span>
        </p>
      </div>
    );
  }

  if (status === "borderline") {
    return (
      <div className="flex gap-2.5 text-[0.9375rem]" role="status">
        <AlertTriangle className="w-[18px] h-[18px] shrink-0 mt-0.5 text-amber-500" aria-hidden />
        <p className="max-w-2xl leading-relaxed">
          <span className="font-medium text-[var(--warning-text)]">At the 8-year import limit.</span>{" "}
          <span className="text-muted">{message}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="flex gap-2.5 text-[0.9375rem]" role="alert">
      <ShieldAlert className="w-[18px] h-[18px] shrink-0 mt-0.5 text-red-500" aria-hidden />
      <div className="max-w-2xl">
        <p className="leading-relaxed">
          <span className="font-medium text-red-600">Not registrable in Kenya (over 8 years).</span>{" "}
          <span className="text-muted">{message}</span>
        </p>
        <p className="duty-note mt-1.5">
          For {new Date().getFullYear()}, target model year {oldestImportableYear} or newer. The tax estimate below is
          illustrative only — NTSA will not register this age.
        </p>
      </div>
    </div>
  );
}
