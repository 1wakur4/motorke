import { z } from "zod";
import { DEFAULT_DUTY_RATES, getDefaultDutyRates } from "./duty";
import { db } from "@/lib/db";
import { unstable_cache } from "next/cache";

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const dutyRatesSchema = z.object({
  version: z.string().optional(),
  source: z.string().optional(),
  effectiveFrom: z.string().optional(),
  fetchedAt: z.string().optional(),
  /** Must be "kra-template-2025" for overrides to apply; older payloads are ignored. */
  method: z.string().optional(),
  retailMarkupDivisor: z.coerce.number().gt(0).max(2).optional(),
  importDutyRate: z.coerce.number().min(0).max(1).optional(),
  importDutyRateElectric: z.coerce.number().min(0).max(1).optional(),
  idfRate: z.coerce.number().min(0).max(1),
  vatRate: z.coerce.number().min(0).max(1),
  rdlRate: z.coerce.number().min(0).max(1).optional(),
  rdlAmount: z.coerce.number().min(0).optional(),
  depreciationBands: z
    .array(
      z.object({
        maxAge: z.coerce.number().int().min(1).nullable(),
        factor: z.coerce.number().gt(0).lte(1),
      })
    )
    .min(1),
  excise: z.object({
    electricRate: z.coerce.number().min(0).max(1),
    defaultRate: z.coerce.number().min(0).max(1).optional(),
    bands: z
      .array(
        z.object({
          minCC: z.coerce.number().int().min(0),
          maxCC: z.coerce.number().int().positive().nullable(),
          fuelTypes: z.array(z.string()).optional(),
          rate: z.coerce.number().min(0).max(1),
          label: z.string().optional(),
        })
      )
      .min(1),
  }),
});

function normalizeRates(rawRates) {
  const parsed = dutyRatesSchema.parse(rawRates);

  const depreciationBands = [...parsed.depreciationBands].sort((a, b) => {
    if (a.maxAge == null) return 1;
    if (b.maxAge == null) return -1;
    return a.maxAge - b.maxAge;
  });

  const exciseBands = [...parsed.excise.bands].sort((a, b) => a.minCC - b.minCC);

  return {
    method: "kra-template-2025",
    retailMarkupDivisor: parsed.retailMarkupDivisor ?? DEFAULT_DUTY_RATES.retailMarkupDivisor,
    importDutyRate: parsed.importDutyRate ?? DEFAULT_DUTY_RATES.importDutyRate,
    importDutyRateElectric:
      parsed.importDutyRateElectric ?? DEFAULT_DUTY_RATES.importDutyRateElectric,
    idfRate: parsed.idfRate,
    vatRate: parsed.vatRate,
    rdlRate: parsed.rdlRate ?? DEFAULT_DUTY_RATES.rdlRate,
    rdlAmount: parsed.rdlAmount ?? DEFAULT_DUTY_RATES.rdlAmount,
    depreciationBands,
    excise: {
      electricRate: parsed.excise.electricRate,
      defaultRate: parsed.excise.defaultRate ?? DEFAULT_DUTY_RATES.excise.defaultRate,
      bands: exciseBands,
    },
    metadata: {
      version: parsed.version || null,
      source: parsed.source || null,
      effectiveFrom: parsed.effectiveFrom || DEFAULT_DUTY_RATES.effectiveFrom,
      fetchedAt: parsed.fetchedAt || null,
    },
  };
}

export const getDutyRates = unstable_cache(
  async () => {
    try {
      const customRatesStr = await db.setting.findUnique({
        where: { key: "advanced_duty_json" },
      });

      if (customRatesStr && customRatesStr.value && customRatesStr.value.trim() !== "") {
        const payload = JSON.parse(customRatesStr.value);
        // Overrides only apply to the current engine. Pre-July-2025 payloads
        // (25% duty, IDF 3.5%, CRSP-ratio bands) would silently reintroduce
        // the old wrong math, so they are ignored until re-saved.
        if (payload?.method !== "kra-template-2025") {
          console.warn(
            "Ignoring legacy advanced_duty_json override (method !== kra-template-2025)"
          );
          return {
            rates: getDefaultDutyRates(),
            meta: {
              source: "legacy-config-ignored",
              effectiveFrom: DEFAULT_DUTY_RATES.effectiveFrom,
              lastUpdated: new Date().toISOString(),
              fallback: false,
              stale: true,
            },
          };
        }
        const normalized = normalizeRates(payload);
        
        return {
          rates: clone(normalized),
          meta: {
            source: "admin-settings",
            effectiveFrom: null,
            lastUpdated: new Date().toISOString(),
            fallback: false,
            stale: false,
          },
        };
      }
    } catch (error) {
      console.warn("Failed to parse custom duty rates:", error.message);
    }

    return {
      rates: getDefaultDutyRates(),
      meta: {
        source: "local-default",
        effectiveFrom: DEFAULT_DUTY_RATES.effectiveFrom,
        lastUpdated: null,
        fallback: true,
        stale: false,
      },
    };
  },
  ["duty-rates-config"],
  { tags: ["duty-rates-config"], revalidate: 3600 }
);

