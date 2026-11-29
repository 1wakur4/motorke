"use client";

import Link from "next/link";
import { getImportYearWindow } from "@/lib/duty-import-eligibility";

/**
 * Slim hero: breadcrumb, H1, one-line promise, one meta line.
 * The calculator itself is the only entry point — no competing CTAs,
 * no duplicate eligibility box (the result card's banner covers the
 * 8-year rule exactly once).
 */
export default function DutyPageHero({ compact = false, children = null }) {
  if (compact) return null;

  const { referenceYear, oldestImportableYear } = getImportYearWindow();

  return (
    <section className="relative overflow-hidden border-b border-border bg-accent-wash">
      <div className="home-shell pt-2 pb-5 sm:pb-6">
        <div className="max-w-6xl mx-auto">
          <nav className="text-xs text-muted mb-3" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-text font-medium">
              Home
            </Link>
            <span className="mx-2">/</span>
            <span className="text-text">Duty calculator</span>
          </nav>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-text tracking-tight">
            KRA import duty calculator
          </h1>
          <p className="text-sm text-muted mt-2 max-w-2xl leading-relaxed">
            Search a make and model to get the official July-2025 CRSP template breakdown —
            customs value, import duty, excise, VAT, IDF and RDL — then browse matching stock.
          </p>
          <p className="text-[11px] text-muted mt-2">
            Rates effective July 2025 · 8-year rule: {referenceYear} needs model year{" "}
            <span className="font-semibold text-secondary">{oldestImportableYear}+</span>
          </p>

          {children ? <div className="mt-4 relative z-10">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
