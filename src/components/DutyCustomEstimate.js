"use client";

import { useState } from "react";
import { Calculator, ChevronDown } from "lucide-react";

const FUEL_OPTIONS = [
  { value: "PETROL", label: "Petrol" },
  { value: "DIESEL", label: "Diesel" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "ELECTRIC", label: "Electric" },
  { value: "LPG", label: "LPG" },
];

const currentYear = new Date().getFullYear();

/**
 * Manual CRSP entry. Sits on a hairline as a disclosure row — the panel has no
 * box of its own, and the fields are the only elements with a border because
 * they are the only elements you type into.
 */
export default function DutyCustomEstimate({ open: controlledOpen, onOpenChange, onSubmit, loading = false }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [trim, setTrim] = useState("");
  const [year, setYear] = useState(String(currentYear - 2));
  const [engineCC, setEngineCC] = useState("2000");
  const [fuelType, setFuelType] = useState("PETROL");
  const [crspKes, setCrspKes] = useState("");
  const [formError, setFormError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError("");

    const y = parseInt(year, 10);
    const cc = parseInt(engineCC, 10);
    const crsp = parseInt(String(crspKes).replace(/\D/g, ""), 10);

    if (!make.trim() || !model.trim()) {
      setFormError("Make and model are required.");
      return;
    }
    if (!Number.isFinite(y) || y < 1980 || y > currentYear + 1) {
      setFormError("Enter a valid model year.");
      return;
    }
    if (!Number.isFinite(cc) || cc < 600 || cc > 8000) {
      setFormError("Engine CC should be between 600 and 8000.");
      return;
    }
    if (!Number.isFinite(crsp) || crsp <= 0) {
      setFormError("Enter the KRA CRSP value in KES (from your agent or KRA schedule).");
      return;
    }

    onSubmit?.({
      make: make.trim(),
      model: model.trim(),
      trim: trim.trim() || undefined,
      year: y,
      engineCC: cc,
      fuelType,
      crspKes: crsp,
    });
  };

  return (
    <div className="duty-rule mt-6">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="duty-disclose"
      >
        Can&apos;t find your car? Enter details manually
        <ChevronDown className="w-4 h-4" aria-hidden />
      </button>

      {open && (
        <form onSubmit={handleSubmit} className="grid gap-5 pb-6">
          <p className="duty-note max-w-2xl">
            Use the CRSP from KRA or your clearing agent. We&apos;ll calculate taxes even if this exact variant is not
            in our catalog yet.
          </p>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="duty-note mb-2 block">Make</span>
              <input
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="Toyota"
                className="duty-input"
              />
            </label>
            <label className="block">
              <span className="duty-note mb-2 block">Model</span>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Wish"
                className="duty-input"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="duty-note mb-2 block">Trim (optional)</span>
              <input
                value={trim}
                onChange={(e) => setTrim(e.target.value)}
                placeholder="e.g. TX, Premium"
                className="duty-input"
              />
            </label>
            <label className="block">
              <span className="duty-note mb-2 block">Year</span>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                min={1980}
                max={currentYear + 1}
                className="duty-input"
              />
            </label>
            <label className="block">
              <span className="duty-note mb-2 block">Engine CC</span>
              <input
                type="number"
                value={engineCC}
                onChange={(e) => setEngineCC(e.target.value)}
                min={600}
                max={8000}
                className="duty-input"
              />
            </label>
            <label className="block">
              <span className="duty-note mb-2 block">Fuel</span>
              <select value={fuelType} onChange={(e) => setFuelType(e.target.value)} className="duty-input">
                {FUEL_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="duty-note mb-2 block">KRA CRSP (KES)</span>
              <input
                value={crspKes}
                onChange={(e) => setCrspKes(e.target.value)}
                inputMode="numeric"
                placeholder="e.g. 2,400,000"
                className="duty-input"
              />
            </label>
          </div>

          {formError && (
            <p className="text-[0.9375rem] text-red-500" role="alert">
              {formError}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn btn-primary justify-self-start">
            <Calculator className="w-4 h-4" aria-hidden />
            {loading ? "Calculating…" : "Calculate from CRSP"}
          </button>
        </form>
      )}
    </div>
  );
}
