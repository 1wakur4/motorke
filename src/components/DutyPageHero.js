"use client";

import Link from "next/link";
import { getImportYearWindow } from "@/lib/duty-import-eligibility";

/**
 * Slim hero: breadcrumb, one display line, one promise, one meta line.
 * No tinted band and no rule under it — the type sits straight on the page
 * background and the calculator below is the only thing to act on.
 */
export default function DutyPageHero({ compact = false, children = null }) {
  if (compact) return null;

  const { referenceYear, oldestImportableYear } = getImportYearWindow();

  return (
    <section>
      <div className="home-shell pt-6 pb-2 sm:pt-8">
        <div className="mx-auto max-w-3xl">
          <nav className="duty-note mb-5" aria-label="Breadcrumb">
            <Link href="/" className="text-muted hover:text-text">
              Home
            </Link>
            <span className="mx-2 text-dim">/</span>
            <span className="text-secondary">Duty calculator</span>
          </nav>

          <h1 className="duty-display text-text">KRA import duty calculator</h1>
          <p className="duty-lede mt-4">
            Search a make and model to get the official July-2025 CRSP template breakdown —
            customs value, import duty, excise, VAT, IDF and RDL — then browse matching stock.
          </p>
          <p className="duty-note mt-5">
            Rates effective July 2025 · 8-year rule: {referenceYear} needs model year{" "}
            <span className="font-semibold text-secondary">{oldestImportableYear}+</span>
          </p>

          {children ? <div className="mt-6 relative z-10">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
