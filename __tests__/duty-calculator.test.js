/** @jest-environment node */

import {
  calculateDutyBreakdown,
  computeCustomsValueFromCrsp,
  getAgeYearsFromYear,
  resolveDepreciationFactor,
  resolveImportDutyRate,
  resolveExciseRate,
  getDefaultDutyRates,
} from "@/lib/duty";

/**
 * Golden values from KRA's official "TEMPLATE 2025" sheet
 * (New-CRSP---July-2025.xlsx, effective 1 July 2025), CRSP=1000, depreciation 0.
 */
describe("duty engine vs KRA TEMPLATE 2025 worked examples", () => {
  const rates = getDefaultDutyRates();

  test("≤1500cc: CV 425.713, grand total 393.444", () => {
    const r = calculateDutyBreakdown({
      crspKes: 1000, ageYears: 0, engineCC: 1200, fuelType: "PETROL", rates,
    });
    expect(r.customsValue).toBeCloseTo(425.71306939123036, 1);
    expect(r.importDuty).toBeCloseTo(149.0, 0);
    expect(r.excise).toBeCloseTo(114.94, 0);
    expect(r.vat).toBeCloseTo(110.34, 0);
    expect(r.idf).toBeCloseTo(10.64, 0);
    expect(r.rdl).toBeCloseTo(8.51, 0);
    // Per-line rounding to whole KES can shift the sum by <1 vs the sheet's float total.
    expect(Math.abs(r.totalTaxes - 393.444)).toBeLessThan(1);
  });

  test(">1500cc: CV 408.685, grand total 409.706", () => {
    const r = calculateDutyBreakdown({
      crspKes: 1000, ageYears: 0, engineCC: 2000, fuelType: "PETROL", rates,
    });
    expect(r.customsValue).toBeCloseTo(408.68454661558116, 1);
    expect(Math.abs(r.totalTaxes - 409.70625798212012)).toBeLessThan(1);
  });

  test("petrol >3000cc / diesel >2500cc: CV 378.412, grand total 438.617", () => {
    const petrol = calculateDutyBreakdown({
      crspKes: 1000, ageYears: 0, engineCC: 3500, fuelType: "PETROL", rates,
    });
    expect(petrol.customsValue).toBeCloseTo(378.41161723664919, 1);
    expect(Math.abs(petrol.totalTaxes - 438.61690553900007)).toBeLessThan(1);

    const diesel = calculateDutyBreakdown({
      crspKes: 1000, ageYears: 0, engineCC: 2501, fuelType: "DIESEL", rates,
    });
    expect(diesel.customsValue).toBeCloseTo(378.41161723664919, 1);
  });

  test("electric: 25% duty, 10% excise (self-consistent divisor)", () => {
    const r = calculateDutyBreakdown({
      crspKes: 1000, ageYears: 0, engineCC: 0, fuelType: "ELECTRIC", isElectric: true, rates,
    });
    expect(r.importDutyRate).toBe(0.25);
    expect(r.exciseRate).toBe(0.1);
    expect(r.customsValue).toBeCloseTo(1000 / 1.25 / 1.25 / 1.1 / 1.16, 1);
  });
});

describe("depreciation (direct imports, TEMPLATE 2025)", () => {
  const rates = getDefaultDutyRates();

  test.each([
    [0, 1], [1, 1], [2, 0.8], [3, 0.7], [4, 0.6], [5, 0.5], [6, 0.45], [7, 0.4], [8, 0.35], [9, 0.35],
  ])("age %i years → factor %f", (age, factor) => {
    expect(resolveDepreciationFactor(age, rates)).toBe(factor);
  });

  test("2018 model in 2026 is 8 years old", () => {
    expect(getAgeYearsFromYear(2018)).toBe(new Date().getFullYear() - 2018);
  });
});

describe("rate resolution", () => {
  const rates = getDefaultDutyRates();

  test("import duty: flat 35% ICE, 25% EV", () => {
    expect(resolveImportDutyRate(1500, "PETROL", rates)).toBe(0.35);
    expect(resolveImportDutyRate(2000, "DIESEL", rates)).toBe(0.35);
    expect(resolveImportDutyRate(4500, "DIESEL", rates)).toBe(0.35);
    expect(resolveImportDutyRate(0, "ELECTRIC", rates, true)).toBe(0.25);
  });

  test("excise bands", () => {
    expect(resolveExciseRate(1500, "PETROL", rates)).toBe(0.2);
    expect(resolveExciseRate(1501, "PETROL", rates)).toBe(0.25);
    expect(resolveExciseRate(3001, "PETROL", rates)).toBe(0.35);
    expect(resolveExciseRate(2501, "DIESEL", rates)).toBe(0.35);
    expect(resolveExciseRate(0, "ELECTRIC", rates, true)).toBe(0.1);
  });
});

describe("realistic CRSP estimates", () => {
  test("2018 Land Cruiser V8 4500cc diesel, CRSP 8.5M — official template math", () => {
    const crsp = 8_500_000;
    const ageYears = getAgeYearsFromYear(2018);
    const r = calculateDutyBreakdown({
      crspKes: crsp, ageYears, engineCC: 4500, fuelType: "DIESEL", isElectric: false,
    });

    expect(r.depreciatedCrsp).toBe(Math.round(crsp * 0.35)); // 8-year band
    const cv = r.customsValue;
    expect(cv).toBeCloseTo(r.depreciatedCrsp / 1.25 / 1.35 / 1.35 / 1.16, 2);
    expect(r.importDuty).toBe(Math.round(cv * 0.35));
    expect(r.excise).toBe(Math.round((cv + r.importDuty) * 0.35));
    expect(r.vat).toBe(Math.round((cv + r.importDuty + r.excise) * 0.16));
    expect(r.idf).toBe(Math.round(cv * 0.025));
    expect(r.rdl).toBe(Math.round(cv * 0.02));
    expect(r.totalTaxes).toBe(r.importDuty + r.excise + r.vat + r.idf + r.rdl);
    // Old engine said 1,314,712 with a guessed CV; official CV is derived backwards.
    expect(r.totalTaxes).toBeGreaterThan(1_200_000);
    expect(r.totalTaxes).toBeLessThan(crsp);
  });

  test("customs value must stay below the depreciated CRSP (taxes are stripped out)", () => {
    const { customsValue, depreciatedCrsp } = computeCustomsValueFromCrsp({
      crspKes: 3_200_000, ageYears: 8, engineCC: 2200, fuelType: "PETROL",
    });
    expect(depreciatedCrsp).toBe(1_120_000);
    expect(customsValue).toBeLessThan(depreciatedCrsp);
    expect(customsValue).toBeGreaterThan(0);
  });

  test("legacy CIF path (no CRSP) still produces a positive stack", () => {
    const r = calculateDutyBreakdown({
      cifKes: 2_000_000, ageYears: 4, engineCC: 1500, fuelType: "PETROL",
    });
    expect(r.customsValue).toBe(Math.round(2_000_000 * 0.6)); // >3–4yr = 40% depreciation
    expect(r.totalTaxes).toBeGreaterThan(0);
    expect(r.method).toBe("kra-template-2025");
  });
});
