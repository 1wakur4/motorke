"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, Share2, ArrowUpRight, Calculator, Printer, ChevronDown } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { FUEL_LABELS } from "@/lib/constants";
import { carsHubPathForDutyVehicle } from "@/lib/duty-vehicle-slug";
import { getSupportWhatsAppHref } from "@/lib/site-contact";
import TrackedLink from "@/components/TrackedLink";
import DutyPopularChips from "@/components/DutyPopularChips";
import DutyTaxBreakdownChart from "@/components/DutyTaxBreakdownChart";
import DutyImportEligibilityBanner from "@/components/DutyImportEligibilityBanner";
import DutyCustomEstimate from "@/components/DutyCustomEstimate";
import MobileBottomBarSignal from "@/components/MobileBottomBarSignal";

const WHATSAPP_ICON_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

function sessionKey() {
  if (typeof window === "undefined") return null;
  const key = "wmh-duty-session";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID?.() || String(Date.now());
    localStorage.setItem(key, id);
  }
  return id;
}

function useDebounced(value, ms = 280) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function DutyCalculator({
  initialVehicle = null,
  initialEstimate = null,
  pageSlug = null,
  onVehicleChange = null,
  popularVehicles = [],
}) {
  const searchId = useId();
  const resultsRef = useRef(null);
  const actionBarRef = useRef(null);
  const manualEstimateRef = useRef(null);
  const onVehicleChangeRef = useRef(onVehicleChange);
  const lastEstimateRef = useRef(null);
  const calculateAbortRef = useRef(null);
  useEffect(() => {
    onVehicleChangeRef.current = onVehicleChange;
  }, [onVehicleChange]);
  const [query, setQuery] = useState(initialVehicle?.label || "");
  const [customPanelOpen, setCustomPanelOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(initialVehicle);
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [purchasePrice, setPurchasePrice] = useState("");
  const [freightPrice, setFreightPrice] = useState("");
  // Declared here (not next to stockMake) because the action-bar sizing effect
  // below lists it in its deps — a later `const` would still be in its TDZ.
  const showActionBar = Boolean(estimate && !loading);

  const debouncedQuery = useDebounced(query);
  const debouncedPurchase = useDebounced(purchasePrice, 400);
  const debouncedFreight = useDebounced(freightPrice, 400);

  const runEstimate = useCallback(
    async ({ vehicle, manual, purchaseOverride }) => {
      if (!vehicle?.id && !manual) return;

      calculateAbortRef.current?.abort();
      const controller = new AbortController();
      calculateAbortRef.current = controller;

      setLoading(true);
      setError("");
      try {
        const purchaseRaw = purchaseOverride ?? debouncedPurchase;
        const purchaseParsed = purchaseRaw ? parseInt(String(purchaseRaw).replace(/\D/g, ""), 10) : NaN;
        const purchaseField =
          Number.isFinite(purchaseParsed) && purchaseParsed > 0 ? { purchasePriceKes: purchaseParsed } : {};

        const freightRaw = debouncedFreight;
        const freightParsed = freightRaw ? parseInt(String(freightRaw).replace(/\D/g, ""), 10) : NaN;
        const freightField =
          Number.isFinite(freightParsed) && freightParsed > 0 ? { freightKes: freightParsed } : {};

        const body = vehicle?.id
          ? {
              vehicleId: vehicle.id,
              searchQuery: vehicle.label || query,
              sessionKey: sessionKey(),
              ...purchaseField,
              ...freightField,
            }
          : {
              make: manual.make,
              model: manual.model,
              trim: manual.trim,
              year: manual.year,
              engineCC: manual.engineCC,
              fuelType: manual.fuelType,
              crspKes: manual.crspKes,
              searchQuery: `${manual.year} ${manual.make} ${manual.model}`.trim(),
              sessionKey: sessionKey(),
              ...purchaseField,
              ...freightField,
            };

        const res = await fetch("/api/duty/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Calculation failed");
        if (controller.signal.aborted) return;
        setEstimate(data.estimate);
        lastEstimateRef.current = data.estimate;
        if (manual) {
          manualEstimateRef.current = manual;
          setSelected(null);
        } else {
          manualEstimateRef.current = null;
        }
      } catch (e) {
        if (e?.name === "AbortError") return;
        setError(e.message || "Could not calculate duty");
        setEstimate(null);
        lastEstimateRef.current = null;
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [query, debouncedPurchase, debouncedFreight],
  );

  const applyVehicle = useCallback(
    (vehicle) => {
      if (!vehicle?.id) return;
      setSelected(vehicle);
      setQuery(vehicle.label);
      setSuggestions([]);
      setCustomPanelOpen(false);
      manualEstimateRef.current = null;
      runEstimate({ vehicle });
      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    },
    [runEstimate],
  );

  useEffect(() => {
    if (initialVehicle?.id) {
      if (initialEstimate) {
        setSelected(initialVehicle);
        setQuery(initialVehicle.label);
        setSuggestions([]);
        setCustomPanelOpen(false);
        manualEstimateRef.current = null;
        setEstimate(initialEstimate);
        lastEstimateRef.current = initialEstimate;
      } else {
        applyVehicle(initialVehicle);
      }
    }
  }, [initialVehicle?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const base = lastEstimateRef.current;
    if (!base) return;
    const raw = debouncedPurchase;
    const parsed = raw ? parseInt(String(raw).replace(/\D/g, ""), 10) : NaN;
    const purchase = Number.isFinite(parsed) && parsed > 0 ? parsed : null;

    const freightRaw = debouncedFreight;
    const freightParsed = freightRaw ? parseInt(String(freightRaw).replace(/\D/g, ""), 10) : NaN;
    const freightKes =
      Number.isFinite(freightParsed) && freightParsed > 0
        ? freightParsed
        : base.breakdown.freightProxyKes;
    const clearingEstimate = base.breakdown.totalTaxes + freightKes;

    setEstimate((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        purchasePriceKes: purchase,
        breakdown: {
          ...prev.breakdown,
          freightProxyKes: freightKes,
          clearingEstimate,
          totalLandedWithPurchase: purchase ? purchase + clearingEstimate : null,
        },
      };
    });
  }, [debouncedPurchase, debouncedFreight]);

  useEffect(() => {
    if (selected) {
      onVehicleChangeRef.current?.(selected);
    } else if (estimate?.make) {
      onVehicleChangeRef.current?.({ make: estimate.make, model: estimate.model });
    } else {
      onVehicleChangeRef.current?.(null);
    }
  }, [selected, estimate?.make, estimate?.model]);

  useEffect(() => () => calculateAbortRef.current?.abort(), []);

  // Publish this bar's height so the cookie banner can stack above it instead
  // of painting across the View stock / Quote buttons (it hardcodes only the
  // tab bar's clearance). See .duty-action-bar / body.has-bottom-action-bar.
  useEffect(() => {
    const el = actionBarRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const write = () =>
      document.documentElement.style.setProperty(
        "--page-action-bar-block",
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    write();
    const ro = new ResizeObserver(write);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--page-action-bar-block");
    };
  }, [showActionBar]);

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.length < 1 || selected) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/duty/vehicles/search?q=${encodeURIComponent(debouncedQuery)}&limit=20`,
        );
        const data = await res.json();
        if (!cancelled) {
          const list = data.vehicles || [];
          setSuggestions(list);
          if (list.length === 0 && debouncedQuery.length >= 2) setCustomPanelOpen(true);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, selected]);

  const clearSelection = () => {
    setSelected(null);
    setEstimate(null);
    lastEstimateRef.current = null;
    setQuery("");
    setPurchasePrice("");
    setFreightPrice("");
    setError("");
    manualEstimateRef.current = null;
    setCustomPanelOpen(false);
  };

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const slug = selected?.slug || pageSlug;
    return slug ? `${window.location.origin}/duty/${slug}` : window.location.href;
  }, [selected?.slug, pageSlug]);

  const handleShare = async () => {
    const text = estimate
      ? `Import taxes for ${estimate.label}: ${formatPrice(estimate.breakdown.totalTaxes)} (BIDGARI)${
          estimate.breakdown.totalLandedWithPurchase
            ? `. All-in ~${formatPrice(estimate.breakdown.totalLandedWithPurchase)} with your purchase price`
            : ""
        }`
      : "Kenya import duty calculator, BIDGARI";
    if (navigator.share) {
      try {
        await navigator.share({ title: "Import duty estimate", text, url: shareUrl });
        return;
      } catch {
        /* fall through */
      }
    }
    await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappHref = useMemo(() => {
    if (!estimate) return null;
    const text =
      `Hi BIDGARI, I'd like an official quote to import a ${estimate.label}. ` +
      `My duty estimate is ${formatPrice(estimate.breakdown.totalTaxes)}` +
      (estimate.breakdown.totalLandedWithPurchase
        ? ` (all-in ~${formatPrice(estimate.breakdown.totalLandedWithPurchase)})`
        : "") +
      `. ${shareUrl}`;
    return getSupportWhatsAppHref(text);
  }, [estimate, shareUrl]);

  const stockMake = selected?.make ?? estimate?.make;
  const stockModel = selected?.model ?? estimate?.model;
  const marketplaceHref =
    stockMake ? carsHubPathForDutyVehicle({ make: stockMake, model: stockModel }) : "/cars";

  const pct = (x, d = 0) => `${((Number(x) || 0) * 100).toFixed(d)}%`;
  const b = estimate?.breakdown;
  const tableRows = b
    ? [
        { label: "CRSP (benchmark — not paid to seller)", value: formatPrice(b.crspReferenceKes) },
        {
          label: `KRA customs value${b.depFactor != null ? ` (×${(1 - b.depFactor).toFixed(2)} after age)` : ""}`,
          value: formatPrice(b.customsValue),
        },
        { label: `Import duty — ${pct(b.importDutyRate)} of CV`, value: formatPrice(b.importDuty) },
        {
          label: `Excise — ${pct(b.exciseRate)} (${b.exciseLabel || ""}) on CV + duty`,
          value: formatPrice(b.excise),
        },
        { label: `VAT — ${pct(b.vatRate || 0.16)} on CV + duty + excise`, value: formatPrice(b.vat) },
        { label: `IDF — ${pct(b.idfRate || 0.025, 1)} of CV`, value: formatPrice(b.idf) },
        { label: `RDL — ${pct(b.rdlRate || 0.02)} of CV`, value: formatPrice(b.rdl) },
        { label: "Total taxes & levies", value: formatPrice(b.totalTaxes), strong: true },
        { label: "Shipping & export proxy", value: formatPrice(b.freightProxyKes) },
        { label: "Taxes + shipping (excl. car price)", value: formatPrice(b.clearingEstimate), strong: true },
      ]
    : [];

  const searchBlock = (
    <div className="relative duty-print-hide">
      <label htmlFor={searchId} className="sr-only">
        Search vehicle to calculate import duty
      </label>
      <div className="duty-field">
        <Search className="w-[18px] h-[18px] shrink-0 text-muted" aria-hidden />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (selected) setSelected(null);
            setEstimate(null);
          }}
          placeholder='Search e.g. "Mazda CX-5 2018" or "Toyota Prado"'
          autoComplete="off"
        />
        {selected && (
          <button
            type="button"
            onClick={clearSelection}
            className="duty-note shrink-0 text-muted hover:text-text"
          >
            Clear
          </button>
        )}
      </div>
      {suggestions.length > 0 && !selected && (
        <ul className="duty-pop">
          {suggestions.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => applyVehicle(v)}
              >
                <span className="block text-[0.9375rem] font-medium text-text">{v.label}</span>
                <span className="duty-note mt-0.5 block">
                  {v.engineCC}cc, {FUEL_LABELS[v.fuelType] || v.fuelType}, CRSP {formatPrice(v.crspKes)}
                  {v.importEligibility?.status === "ineligible" && (
                    <span className="ml-2 text-red-500">· Over 8yr limit</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {searching && !selected && (
        <p className="duty-note absolute left-0 right-0 mt-1 px-5 py-2 z-30">
          Searching…
        </p>
      )}
    </div>
  );

  return (
    <div>
      {searchBlock}

      {popularVehicles.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2 duty-print-hide" aria-label="Popular estimates">
          <DutyPopularChips
            vehicles={popularVehicles}
            activeId={selected?.id}
            disabled={loading}
            onSelect={applyVehicle}
          />
        </div>
      )}

      {!searching && query.trim().length >= 2 && !selected && suggestions.length === 0 && (
        <p className="duty-note mt-4 duty-print-hide">
          No catalog match for &ldquo;{query.trim()}&rdquo; — use “Enter details manually” below.
        </p>
      )}

      <div className="duty-print-hide">
        <DutyCustomEstimate
          open={customPanelOpen}
          onOpenChange={setCustomPanelOpen}
          loading={loading}
          onSubmit={(manual) => {
            const label = `${manual.year} ${manual.make} ${manual.model}${manual.trim ? ` ${manual.trim}` : ""}`;
            setQuery(label);
            setSuggestions([]);
            setCustomPanelOpen(false);
            runEstimate({ manual });
            requestAnimationFrame(() => {
              resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            });
          }}
        />
      </div>

      {error && (
        <p className="mt-5 text-[0.9375rem] font-medium text-red-500 duty-print-hide" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <p className="duty-note mt-5 flex items-center gap-2 duty-print-hide">
          <Calculator className="w-4 h-4 animate-pulse" aria-hidden />
          Calculating estimate…
        </p>
      )}

      {!estimate && !loading && !selected && (
        <p className="duty-note mt-5 duty-print-hide">
          Search or pick a popular estimate above for an instant breakdown.
        </p>
      )}

      <div ref={resultsRef}>
        {estimate && !loading && (
          <section className="mt-12">
            <p className="duty-label">Your estimate</p>
            <h2 className="duty-title mt-1.5 text-text">{estimate.label}</h2>
            <p className="duty-note mt-2">
              {estimate.engineCC}cc · {FUEL_LABELS[estimate.fuelType]} · {estimate.ageYears} yrs
            </p>

            <div className="mt-5">
              <DutyImportEligibilityBanner eligibility={estimate.importEligibility} />
            </div>

            <div className="duty-rule mt-8 pt-7">
              <p className="duty-label">
                {estimate.importEligibility?.status === "ineligible"
                  ? "Tax estimate only, not registrable"
                  : "Estimated taxes & levies (KRA)"}
              </p>
              <p
                className={`duty-figure mt-3 ${
                  estimate.importEligibility?.status === "ineligible"
                    ? "text-muted line-through decoration-2"
                    : "text-text"
                }`}
              >
                {formatPrice(estimate.breakdown.totalTaxes)}
              </p>
              <p className="duty-note mt-4 max-w-xl">
                {estimate.importEligibility?.status === "ineligible"
                  ? "Duties may still apply at customs, but NTSA will not register this vehicle for Kenyan roads."
                  : "Import duty, excise, VAT, IDF & RDL, compounded per KRA. CRSP is not included (it is only used to derive customs value)."}
              </p>
            </div>

            {estimate.breakdown.totalLandedWithPurchase && (
              <div className="duty-rule mt-8 pt-6">
                <p className="duty-label">Your estimated all-in cost</p>
                <p className="mt-2 text-[1.75rem] font-semibold tracking-[-0.03em] tabular-nums text-text">
                  {formatPrice(estimate.breakdown.totalLandedWithPurchase)}
                </p>
                <p className="duty-note mt-2 max-w-xl">
                  Purchase price + shipping ({formatPrice(estimate.breakdown.freightProxyKes)}) + taxes (
                  {formatPrice(estimate.breakdown.totalTaxes)}). Excludes clearing-agent fees.
                </p>
              </div>
            )}

            <div className="mt-9">
              <DutyTaxBreakdownChart breakdown={estimate.breakdown} />
            </div>

            <table className="duty-table mt-9">
              <caption className="sr-only">Tax breakdown for {estimate.label}</caption>
              <tbody>
                {tableRows.map((row) => (
                  <tr key={row.label} className={row.strong ? "duty-row--total" : undefined}>
                    <th scope="row">{row.label}</th>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-8 flex flex-col sm:flex-row gap-3 no-print">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 btn btn-success btn-lg"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d={WHATSAPP_ICON_PATH} />
                  </svg>
                  Get official quote
                </a>
              )}
              <TrackedLink
                href={marketplaceHref}
                eventName="duty_view_matching_stock"
                eventPayload={{ make: stockMake, model: stockModel }}
                className="flex-1 btn btn-primary btn-lg"
              >
                View matching stock <ArrowUpRight className="w-4 h-4" aria-hidden />
              </TrackedLink>
              <div className="flex gap-3 sm:w-auto">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-neutral"
                >
                  <Printer className="w-4 h-4" aria-hidden />
                  Print
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="btn btn-neutral"
                >
                  <Share2 className="w-4 h-4" aria-hidden />
                  {copied ? "Copied" : "Share"}
                </button>
              </div>
            </div>

            <p className="duty-note mt-7 max-w-2xl">
              Indicative only, per KRA's July 2025 CRSP template: customs value = CRSP × (1 − depreciation by age) ÷
              1.25 ÷ (1 + duty) ÷ (1 + excise) ÷ 1.16, then import duty (35%; 25% fully electric), excise on
              (CV + duty) at 20–35% by engine size, VAT 16%, IDF 2.5%, RDL 2%. CRSP is from our reference table.
              KRA's used-vehicle valuation is under court challenge — confirm with KRA or your clearing agent
              before payment.
            </p>
          </section>
        )}
      </div>

      {estimate && !loading && (
        <div className="duty-rule mt-10 duty-print-hide">
          <details className="group">
            <summary className="duty-disclose [&::-webkit-details-marker]:hidden">
              Adjust: your purchase price &amp; shipping
              <ChevronDown
                className="w-4 h-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="grid gap-6 pb-6 sm:grid-cols-2">
              <div>
                <label htmlFor="purchase-price" className="duty-note block mb-2">
                  Overseas purchase price (KES)
                </label>
                <input
                  id="purchase-price"
                  type="text"
                  inputMode="numeric"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="e.g. 1,500,000"
                  className="duty-input"
                />
                <p className="duty-note mt-2">CRSP is a tax benchmark, not the car price. This gives a realistic all-in total.</p>
              </div>
              <div>
                <label htmlFor="freight-price" className="duty-note block mb-2">
                  Shipping &amp; export to Mombasa (KES)
                </label>
                <input
                  id="freight-price"
                  type="text"
                  inputMode="numeric"
                  value={freightPrice}
                  onChange={(e) => setFreightPrice(e.target.value)}
                  placeholder="blank = our estimate"
                  className="duty-input"
                />
                <p className="duty-note mt-2">Freight, insurance and port charges vary; leave blank to use the average proxy.</p>
              </div>
            </div>
          </details>
        </div>
      )}

      {showActionBar && (
        <>
        <MobileBottomBarSignal />
        <div ref={actionBarRef} className="duty-action-bar fixed left-0 right-0 z-40 border-t border-border bg-glass/95 backdrop-blur-md p-4 space-y-2 sm:hidden duty-print-hide">
          <p className="duty-note text-center">
            Est. KRA taxes{" "}
            <span className="text-accent tabular-nums font-semibold">
              {formatPrice(estimate.breakdown.totalTaxes)}
            </span>
          </p>
          <div className="grid grid-cols-2 gap-3">
            <TrackedLink
              href={marketplaceHref}
              eventName="duty_mobile_sticky_stock"
              eventPayload={{ make: stockMake, model: stockModel }}
              className="w-full btn btn-primary btn-lg"
            >
              View stock <ArrowUpRight className="w-4 h-4" />
            </TrackedLink>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full btn btn-success btn-lg"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d={WHATSAPP_ICON_PATH} />
                </svg>
                Quote
              </a>
            )}
          </div>
        </div>
        </>
      )}
    </div>
  );
}
