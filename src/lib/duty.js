/**
 * KRA import-duty engine — implements the official "TEMPLATE 2025" sheet from
 * KRA's Motor Vehicle CRSP schedule (New-CRSP---July-2025.xlsx, effective
 * 1 July 2025). Verified against the sheet's worked examples:
 *
 *   Customs value = CRSP × (1 − depreciation)
 *                   ÷ 1.25            (retail markup haircut)
 *                   ÷ (1 + duty rate)  (35% ICE, 25% fully electric)
 *                   ÷ (1 + excise)     (20% ≤1500cc · 25% >1500cc ·
 *                                       35% petrol>3000cc/diesel>2500cc · 10% EV)
 *                   ÷ 1.16             (VAT)
 *
 *   Import duty = CV × duty rate
 *   Excise      = (CV + duty) × excise rate
 *   VAT         = (CV + duty + excise) × 16%
 *   IDF         = CV × 2.5%
 *   RDL         = CV × 2%
 *
 * Depreciation (direct imports): ≤1yr 0% · >1–2 20% · >2–3 30% · >3–4 40% ·
 * >4–5 50% · >5–6 55% · >6–7 60% · >7–8 65%.
 *
 * Note: KRA's own sheet divides EVs by 1.35 in the CV step but applies 25%
 * duty on the line; we use the actual duty rate in both places (a ~8% higher
 * EV customs value than the sheet's internally inconsistent figure).
 */

/** Standard export/freight proxy added for landed-cost display (USD 2,750 × ~KES/USD). */
export const FREIGHT_PROXY_KES = 2750 * 135;

export const DEFAULT_DUTY_RATES = {
  method: "kra-template-2025",
  effectiveFrom: "2025-07-01",
  /** Fixed retail-markup divisor from KRA's TEMPLATE 2025. */
  retailMarkupDivisor: 1.25,
  /** EAC CET 8703 since July 2025: 35% for assembled passenger vehicles. */
  importDutyRate: 0.35,
  /** Fully electric (HS 8703.80): 25%. */
  importDutyRateElectric: 0.25,
  /** Import Declaration Fee — 2.5% of customs value. */
  idfRate: 0.025,
  /** Railway Development Levy — 2% of customs value. */
  rdlRate: 0.02,
  vatRate: 0.16,
  /** factor = 1 − depreciation, by age in years (direct imports). */
  depreciationBands: [
    { maxAge: 1, factor: 1 },
    { maxAge: 2, factor: 0.8 },
    { maxAge: 3, factor: 0.7 },
    { maxAge: 4, factor: 0.6 },
    { maxAge: 5, factor: 0.5 },
    { maxAge: 6, factor: 0.45 },
    { maxAge: 7, factor: 0.4 },
    { maxAge: null, factor: 0.35 },
  ],
  excise: {
    electricRate: 0.1,
    defaultRate: 0.25,
    bands: [
      { minCC: 0, maxCC: 1500, rate: 0.2, label: "≤1500cc" },
      { minCC: 3001, maxCC: null, fuelTypes: ["PETROL"], rate: 0.35, label: "petrol >3000cc" },
      { minCC: 2501, maxCC: null, fuelTypes: ["DIESEL"], rate: 0.35, label: "diesel >2500cc" },
      { minCC: 1501, maxCC: null, rate: 0.25, label: ">1500cc" },
    ],
  },
};

export function getDefaultDutyRates() {
  return JSON.parse(JSON.stringify(DEFAULT_DUTY_RATES));
}

function asNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getAgeYearsFromYear(year) {
  const currentYear = new Date().getFullYear();
  const parsedYear = asNumber(year, currentYear);
  return Math.max(0, currentYear - parsedYear);
}

function normalizeFuelType(fuelType) {
  return String(fuelType || "PETROL").toUpperCase();
}

function bandMatchesFuel(band, fuelType) {
  if (!band.fuelTypes?.length) return true;
  return band.fuelTypes.map((f) => f.toUpperCase()).includes(fuelType);
}

function bandMatchesCC(band, engineCC) {
  const size = Math.max(0, asNumber(engineCC));
  const min = asNumber(band.minCC, 0);
  const max = band.maxCC == null ? Infinity : asNumber(band.maxCC, Infinity);
  return size >= min && size <= max;
}

/** Depreciation factor (1 − depreciation) for a vehicle age, per TEMPLATE 2025. */
export function resolveDepreciationFactor(ageYears, rates = getDefaultDutyRates()) {
  const bands = rates.depreciationBands || DEFAULT_DUTY_RATES.depreciationBands;
  const age = Math.max(0, asNumber(ageYears));
  const match = bands.find((band) => band.maxAge == null || age <= band.maxAge);
  return asNumber(match?.factor, 1);
}

/**
 * Import duty rate per KRA July 2025: flat 35% for assembled passenger
 * vehicles (HS 8703); 25% for fully electric. `isElectric` is the switch.
 */
export function resolveImportDutyRate(engineCC, fuelType, rates = getDefaultDutyRates(), isElectric = false) {
  if (isElectric || normalizeFuelType(fuelType) === "ELECTRIC") {
    return asNumber(rates.importDutyRateElectric, 0.25);
  }
  return asNumber(rates.importDutyRate, 0.35);
}

function getExciseBand(engineCC, fuelType, bands) {
  const fuel = normalizeFuelType(fuelType);
  const matches = bands.filter((band) => bandMatchesCC(band, engineCC) && bandMatchesFuel(band, fuel));
  if (!matches.length) return null;
  matches.sort((a, b) => {
    const fuelScore = (band) => (band.fuelTypes?.length ? 1 : 0);
    if (fuelScore(b) !== fuelScore(a)) return fuelScore(b) - fuelScore(a);
    return asNumber(b.minCC, 0) - asNumber(a.minCC, 0);
  });
  return matches[0];
}

export function resolveExciseRate(engineCC, fuelType, rates = getDefaultDutyRates(), isElectric = false) {
  if (isElectric || normalizeFuelType(fuelType) === "ELECTRIC") {
    return asNumber(rates.excise?.electricRate, 0.1);
  }
  const band = getExciseBand(engineCC, fuelType, rates.excise?.bands || []);
  if (band) return asNumber(band.rate, 0);
  return asNumber(rates.excise?.defaultRate, 0.25);
}

/**
 * Customs value from CRSP, exactly per KRA TEMPLATE 2025.
 */
export function computeCustomsValueFromCrsp({
  crspKes,
  ageYears,
  engineCC,
  fuelType,
  isElectric = false,
  rates = getDefaultDutyRates(),
}) {
  const crsp = Math.max(0, asNumber(crspKes));
  const depFactor = resolveDepreciationFactor(ageYears, rates);
  const depreciatedCrsp = Math.round(crsp * depFactor);

  const dutyRate = resolveImportDutyRate(engineCC, fuelType, rates, isElectric);
  const exciseRate = resolveExciseRate(engineCC, fuelType, rates, isElectric);
  const markupDivisor = asNumber(rates.retailMarkupDivisor, 1.25) || 1.25;
  const vatDivisor = 1 + asNumber(rates.vatRate, 0.16);

  const customsValue = Math.round(
    (depreciatedCrsp / markupDivisor / (1 + dutyRate) / (1 + exciseRate) / vatDivisor) * 100000
  ) / 100000;

  return {
    customsValue,
    depreciatedCrsp,
    depFactor,
    dutyRate,
    exciseRate,
  };
}

/**
 * KRA import tax stack (TEMPLATE 2025).
 *
 * With `crspKes`: customs value via the official backward computation.
 * Without it (legacy listings priced off declared CIF): customs value =
 * CIF × depreciation factor, then the same tax stack.
 */
export function calculateDutyBreakdown({
  crspKes,
  cifKes,
  ageYears,
  engineCC,
  fuelType,
  isElectric,
  rates = getDefaultDutyRates(),
}) {
  const electric = Boolean(isElectric) || normalizeFuelType(fuelType) === "ELECTRIC";
  let customsValue;
  let depreciatedCrsp = null;
  let depFactor = null;

  if (crspKes != null && asNumber(crspKes) > 0) {
    const cv = computeCustomsValueFromCrsp({
      crspKes,
      ageYears,
      engineCC,
      fuelType,
      isElectric: electric,
      rates,
    });
    customsValue = cv.customsValue;
    depreciatedCrsp = cv.depreciatedCrsp;
    depFactor = cv.depFactor;
  } else {
    depFactor = resolveDepreciationFactor(ageYears, rates);
    customsValue = Math.round(asNumber(cifKes) * depFactor);
  }

  const importDutyRate = resolveImportDutyRate(engineCC, fuelType, rates, electric);
  const importDuty = Math.round(customsValue * importDutyRate);

  const matchedBand = electric
    ? null
    : getExciseBand(engineCC, fuelType, rates.excise?.bands || []);
  const exciseRate = resolveExciseRate(engineCC, fuelType, rates, electric);

  const exciseBase = customsValue + importDuty;
  const excise = Math.round(exciseBase * exciseRate);

  const vatBase = customsValue + importDuty + excise;
  const vatRate = asNumber(rates.vatRate, 0.16);
  const vat = Math.round(vatBase * vatRate);

  const idfRate = asNumber(rates.idfRate, 0.025);
  const rdlRate = asNumber(rates.rdlRate, 0.02);
  const idf = Math.round(customsValue * idfRate);
  const rdl = Math.round(customsValue * rdlRate);

  const totalTaxes = importDuty + excise + vat + idf + rdl;

  return {
    method: rates.method || DEFAULT_DUTY_RATES.method,
    customsValue,
    depreciatedCrsp,
    depFactor,
    importDuty,
    importDutyRate,
    exciseBase,
    excise,
    exciseRate,
    exciseLabel: electric ? "EV rate" : matchedBand?.label || "default",
    vatBase,
    vatRate,
    vat,
    idf,
    idfRate,
    rdl,
    rdlRate,
    total: totalTaxes,
    totalTaxes,
    /** @deprecated Use totalTaxes — CRSP must not be summed as a purchase price. */
    landed: totalTaxes,
  };
}

export function estimateDuty(price, year, options = {}) {
  const ageYears = getAgeYearsFromYear(year);
  const breakdown = calculateDutyBreakdown({
    cifKes: asNumber(price, 0) + FREIGHT_PROXY_KES,
    ageYears,
    engineCC: options.engineCC ?? 1500,
    fuelType: options.fuelType,
    isElectric: options.isElectric ?? false,
    rates: options.rates || getDefaultDutyRates(),
  });

  return Math.round(breakdown.totalTaxes + 150_000);
}

import { getDutyRates } from "./duty-rates";

/** Listing price + freight + taxes when duty not yet paid (price = seller/listing amount). */
export async function computeLandedPriceForDb(price, dutyPaid, year, engineCC, fuelType) {
  let isDutyPaid = true;
  if (dutyPaid === false || dutyPaid === "false" || dutyPaid === 0) {
    isDutyPaid = false;
  }

  if (isDutyPaid) return Number(price);

  const { rates } = await getDutyRates();
  const ageYears = getAgeYearsFromYear(year);
  const breakdown = calculateDutyBreakdown({
    cifKes: asNumber(price, 0) + FREIGHT_PROXY_KES,
    ageYears,
    engineCC: engineCC ? Number(engineCC) : 1500,
    fuelType,
    isElectric: fuelType === "ELECTRIC",
    rates,
  });

  return Math.round(asNumber(price, 0) + FREIGHT_PROXY_KES + breakdown.totalTaxes);
}
