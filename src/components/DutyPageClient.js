"use client";

import { useCallback, useState } from "react";
import DutyCalculator from "@/components/DutyCalculator";
import DutySimilarStock from "@/components/DutySimilarStock";
import DutyTrustBar from "@/components/DutyTrustBar";
import DutySeoContent from "@/components/DutySeoContent";
import DutyPageHero from "@/components/DutyPageHero";
import DutyRelatedSearches from "@/components/DutyRelatedSearches";

export default function DutyPageClient({
  initialVehicle = null,
  initialEstimate = null,
  pageSlug = null,
  popularVehicles = [],
  ratesLastUpdated = null,
  showHero = true,
}) {
  const [stockFilter, setStockFilter] = useState(() =>
    initialVehicle
      ? { make: initialVehicle.make, model: initialVehicle.model }
      : { make: null, model: null },
  );

  const handleVehicleChange = useCallback((vehicle) => {
    setStockFilter((prev) => {
      const next = vehicle?.make
        ? { make: vehicle.make, model: vehicle.model ?? null }
        : { make: null, model: null };
      if (prev.make === next.make && prev.model === next.model) return prev;
      return next;
    });
  }, []);

  return (
    <>
      {showHero && (
        <div className="pt-4 md:pt-6 duty-print-hide">
          <DutyPageHero />
        </div>
      )}

      {/* Bottom padding clears both fixed bars on phones: the duty action bar
          (~105px) stacked on the tab bar (~55px). Above sm: the action bar is
          hidden, above md: so is the tab bar. */}
      <div className="home-shell pb-[11rem] sm:pb-32">
        {/* One column, prose-width: the calculator, then stock, method,
            reference and related links as sections divided by hairlines.
            No cards and no sticky sidebar competing with the results. */}
        <div className="mx-auto max-w-3xl">
          <div id="duty-calculator" className="scroll-mt-24">
            <DutyCalculator
              initialVehicle={initialVehicle}
              initialEstimate={initialEstimate}
              pageSlug={pageSlug}
              popularVehicles={popularVehicles}
              onVehicleChange={handleVehicleChange}
            />
          </div>

          <div className="duty-rule mt-16 pt-10 duty-print-hide">
            <DutySimilarStock make={stockFilter.make} model={stockFilter.model} />
          </div>
          <div className="duty-rule mt-12 pt-6 duty-print-hide">
            <DutyTrustBar lastUpdated={ratesLastUpdated} />
          </div>
          <DutySeoContent />
          <DutyRelatedSearches vehicle={initialVehicle} />
        </div>
      </div>
    </>
  );
}
