#!/usr/bin/env node
/**
 * Convert the official KRA "Motor Vehicle CRSP" workbook (.xlsx) into the
 * starter-catalog CSV schema, then optionally import it into DutyVehicle.
 *
 *   node scripts/import-kra-crsp.mjs                       # convert → CSV + summary
 *   node scripts/import-kra-crsp.mjs --import              # convert + upsert into DB
 *   node scripts/import-kra-crsp.mjs --dry-run --import    # validate without writing
 *   node scripts/import-kra-crsp.mjs path/to/file.xlsx --import
 *
 * Source (effective 1 July 2025):
 *   https://www.kra.go.ke/images/publications/New-CRSP---July-2025.xlsx
 * KRA republishes revisions at /images/publications/ — check the site when a
 * new CRSP/Finance Act notice lands (see data/duty-crsp/README.md).
 *
 * Rows are expanded across the importable year window (8-year rule): one CRSP
 * applies to every model year KRA currently values with it; age depreciation
 * happens in the calculator (src/lib/duty.js), not in the data.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDutyCrspCsv, upsertDutyCrspRows, DUTY_CRSP_CSV_HEADERS } from "./lib/duty-crsp-import.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_XLSX = resolve(ROOT, "data/duty-crsp/New-CRSP---July-2025.xlsx");
const OUT_CSV = resolve(ROOT, "data/duty-crsp/kra-crsp-july-2025.csv");
const SOURCE_TAG = "kra-crsp-july-2025";

// ── args ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const doImport = argv.includes("--import");
const dryRun = argv.includes("--dry-run");
const xlsxPath = resolve(ROOT, argv.find((a) => !a.startsWith("--")) || DEFAULT_XLSX);

if (!existsSync(xlsxPath)) {
  console.error(`XLSX not found: ${xlsxPath}`);
  console.error("Download the official CRSP schedule first (URL in this script's header).");
  process.exit(1);
}

// ── minimal xlsx reader (zip via unzip, sheet1 + sharedStrings) ─────────
function unzipTo(path) {
  return execFileSync("unzip", ["-p", xlsxPath, path], {
    maxBuffer: 64 * 1024 * 1024,
    encoding: "utf8",
  });
}

function findVehicleSheet() {
  let wb, rels;
  try {
    wb = unzipTo("xl/workbook.xml");
    rels = unzipTo("xl/_rels/workbook.xml.rels");
  } catch {
    return "xl/worksheets/sheet1.xml";
  }
  const relMap = {};
  for (const m of rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    relMap[m[1]] = m[2].replace(/^\//, "").startsWith("worksheets/")
      ? `xl/${m[2].replace(/^\//, "")}`
      : `xl/${m[2].replace(/^\//, "")}`;
  }
  const RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  for (const m of wb.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    if (/vehicle crsp/i.test(m[1])) return relMap[m[2]] || "xl/worksheets/sheet1.xml";
  }
  return "xl/worksheets/sheet1.xml";
}

function parseSharedStrings() {
  try {
    const xml = unzipTo("xl/sharedStrings.xml");
    const out = [];
    for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const text = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1])).join("");
      out.push(text);
    }
    return out;
  } catch {
    return [];
  }
}

function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

function sheetRows(shared) {
  const sheetFile = findVehicleSheet().replace(/^xl\//, "");
  const xml = unzipTo(`xl/${sheetFile}`);
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = {};
    for (const c of rowMatch[1].matchAll(/<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1] || "";
      const body = c[2] || "";
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!ref) continue;
      const isShared = /t="s"/.test(attrs);
      const isInline = /t="inlineStr"/.test(attrs);
      let val = "";
      if (isInline) {
        val = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1])).join("");
      } else {
        const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        if (raw != null) val = isShared ? shared[Number(raw)] ?? "" : decodeXml(raw);
      }
      cells[ref] = String(val ?? "").trim();
    }
    rows.push(cells);
  }
  return rows;
}

// ── normalization ───────────────────────────────────────────────────────
const ACRONYMS = new Set([
  "TFSI", "TSI", "TDI", "FSI", "GDI", "VVT", "GT", "GTI", "GTD", "V6", "V8", "V10", "V12",
  "S", "R", "RX", "X", "Z", "LX", "EX", "SX", "TS", "T", "D", "G", "N", "Q", "SUV", "4X4",
  "PHEV", "HEV", "EV", "D4D", "GD", "GX", "TX", "TZ", "VX", "ZX", "RXR", "SL", "SE", "SR",
]);

/** "MERCEDES-BENZ S CLASS" → "Mercedes-Benz S Class"; keeps codes like 3.0TFSI, CX-5, V8. */
function smartCase(raw) {
  return String(raw || "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word) => {
      const parts = word.split(/(-)/);
      return parts
        .map((p) => {
          if (!p) return p;
          if (p === "-") return p;
          if (/\d/.test(p)) return p.toUpperCase();
          const up = p.toUpperCase();
          if (ACRONYMS.has(up) || /^[A-Z]$/.test(p)) return up;
          if (/^[a-z]/.test(p) && /[A-Z]/.test(p.slice(1))) return p; // already mixed case
          return up.length <= 2 && !ACRONYMS.has(up) ? up : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
        })
        .join("");
    })
    .join(" ");
}

/** GASOLINE / DEISEL / DI ESEL / ELECTRIC(EV) / PLUG-IN HYBRID … → enum-ish label. */
function normFuel(raw) {
  const u = String(raw || "").toUpperCase().replace(/[^A-Z/+-]/g, "");
  if (!u) return null;
  const plugOrHybrid = u.includes("HYBRID") || u.includes("PLUG");
  const electric = u.includes("ELEC");
  if (plugOrHybrid) return "HYBRID";
  if (electric && !u.includes("PETROL") && !u.includes("GAS")) return "ELECTRIC";
  if (u.includes("DIESEL") || u.includes("DEISEL") || u.includes("DIESE")) {
    return u.includes("PETROL") ? "PETROL" : "DIESEL";
  }
  if (u.includes("PETROL") || u.includes("GASOLINE") || u === "GAS" || u.includes("CNG") || u.includes("LNG")) {
    return "PETROL";
  }
  if (u.includes("ELECTRIC")) return "ELECTRIC";
  return null;
}

/** "2000cc" | "1500" | "63 kWh" | "(53.0Kwh)" | "130HP" → cc int (0 for battery EVs) or null. */
function normCC(raw, fuel) {
  const s = String(raw || "").trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, "");
  if (!s) return fuel === "ELECTRIC" ? 0 : null;
  if (/^\(?\d+(?:\.\d+)?k?wh\)?$/.test(s)) return fuel === "ELECTRIC" ? 0 : null;
  // Realistic passenger-car engine floor; the KRA sheet has a few typos like
  // "200" or "500" for vans, physically impossible. Must match the importer's
  // non-Electric floor in scripts/lib/duty-crsp-import.mjs (engineCC >= 600).
  const MIN_CC = 600;
  const m = /^(\d+(?:\.\d+)?)(?:cc)?$/.exec(s);
  if (m) {
    const cc = Math.round(Number(m[1]));
    if (cc > 0 && cc <= 8000) return cc >= MIN_CC ? cc : null;
    return null;
  }
  const mixed = /^(\d+(?:\.\d+)?)cc(?:\d+(?:\.\d+)?hp)?$/.exec(s);
  if (mixed) {
    const cc = Math.round(Number(mixed[1]));
    return cc >= MIN_CC && cc <= 8000 ? cc : null;
  }
  return fuel === "ELECTRIC" ? 0 : null; // hp-only etc.
}

const BODY_MAP = {
  SEDAN: "SEDAN", SALOON: "SEDAN", SAL: "SEDAN",
  HATCHBACK: "HATCHBACK", HATCBACK: "HATCHBACK", HATCH: "HATCHBACK",
  SUV: "SUV", SUVCOUPE: "SUV", CROSSOVER: "CROSSOVER",
  COUPE: "COUPE", ROADSTER: "COUPE",
  CONVERTIBLE: "CONVERTIBLE", CONVRTIBLE: "CONVERTIBLE",
  WAGON: "WAGON", SWAGON: "WAGON", STATIONWAGON: "WAGON",
  PICKUP: "PICKUP", PICKUP1: "PICKUP", SCAB: "PICKUP", SCABIN: "PICKUP", SINGLECAB: "PICKUP",
  SINGLECABIN: "PICKUP", DCAB: "PICKUP", DOUBLECAB: "PICKUP", DOUBLECABIN: "PICKUP",
  DUALCAB: "PICKUP", CREWCAB: "PICKUP",
  VAN: "VAN", MINIVAN: "VAN", MINVAN: "VAN", PEOPLEMOVER: "VAN", PM: "VAN",
};
const EXCLUDED_BODIES = new Set([
  "BUS", "MINIBUS", "TRUCK", "TRK", "TIPPER", "MIXER", "TRANSITMIXER", "TRACTOR",
  "PRIMEMOVER", "PRIME", "MOVER", "AMBULANCE", "HEARSE", "SPECIAL", "OTHER", "MOTORCYCLE",
]);

function normBody(raw) {
  const u = String(raw || "").toUpperCase().replace(/[^A-Z]/g, "");
  if (!u) return null;
  if (EXCLUDED_BODIES.has(u)) return "EXCLUDED";
  return BODY_MAP[u] || null;
}

// ── main ────────────────────────────────────────────────────────────────
const shared = parseSharedStrings();
const rows = sheetRows(shared);

// Locate header row (Make/Model/…/CRSP).
const headerIdx = rows.findIndex((r) => Object.values(r).some((v) => /^make$/i.test(String(v))));
if (headerIdx === -1) {
  console.error("Could not find header row with a 'Make' column.");
  process.exit(1);
}
const colOf = (label) => {
  const row = rows[headerIdx];
  for (const [col, v] of Object.entries(row)) {
    if (String(v).replace(/\s+/g, "").toLowerCase() === label.toLowerCase()) return col;
  }
  return null;
};
const C = {
  make: colOf("Make"),
  model: colOf("Model"),
  transmission: colOf("Transmission"),
  cc: colOf("EngineCapacity"),
  body: colOf("BodyType"),
  fuel: colOf("Fuel"),
  crsp: colOf("CRSP(KES.)") || colOf("CRSP(KES)"),
};
if (!C.make || !C.model || !C.cc || !C.fuel || !C.crsp) {
  console.error("Unexpected CRSP sheet columns. Found header:", rows[headerIdx]);
  process.exit(1);
}

const currentYear = new Date().getFullYear();
const oldestImportable = currentYear - 8;
const YEARS = [];
for (let y = oldestImportable; y <= currentYear; y += 1) YEARS.push(y);

const stats = { total: 0, kept: 0, badFuel: 0, badCC: 0, badCrsp: 0, excludedBody: 0, deduped: 0 };
const vehicles = new Map(); // key → {make,model,cc,fuel,body,crsp}

for (let i = headerIdx + 1; i < rows.length; i += 1) {
  const r = rows[i];
  const makeRaw = r[C.make];
  if (!makeRaw) continue;
  stats.total += 1;

  const fuel = normFuel(r[C.fuel]);
  if (!fuel) { stats.badFuel += 1; continue; }

  const cc = normCC(r[C.cc], fuel);
  if (cc == null) { stats.badCC += 1; continue; }

  const body = normBody(r[C.body]);
  if (body === "EXCLUDED") { stats.excludedBody += 1; continue; }

  const crspRaw = String(r[C.crsp] || "").replace(/[, ]/g, "");
  const crsp = Math.round(Number(crspRaw));
  if (!Number.isFinite(crsp) || crsp < 100_000) { stats.badCrsp += 1; continue; }

  const make = smartCase(makeRaw);
  const model = smartCase(r[C.model] || "");
  if (!model) continue;

  const key = `${make}|${model}|${cc}|${fuel}|${body || ""}`;
  const existing = vehicles.get(key);
  if (existing) {
    // Same vehicle listed twice (newer model-number/chassis) — keep KRA's
    // highest CRSP so the estimate stays conservative.
    stats.deduped += 1;
    if (crsp > existing.crsp) existing.crsp = crsp;
    continue;
  }
  vehicles.set(key, { make, model, cc, fuel, body, crsp });
}

// Expand across importable years; disambiguate slug collisions with trims.
const byMakeModelYear = new Map();
for (const v of vehicles.values()) {
  for (const year of YEARS) {
    const k = `${v.make}|${v.model}|${year}`;
    if (!byMakeModelYear.has(k)) byMakeModelYear.set(k, []);
    byMakeModelYear.get(k).push({ ...v, year });
  }
}

const outRows = [];
for (const group of byMakeModelYear.values()) {
  if (group.length === 1) {
    outRows.push({ ...group[0], trim: "" });
    continue;
  }
  // Variants share make+model+year (e.g. 2500cc diesel vs 2755cc petrol):
  // give each a distinct trim so slugs stay unique.
  for (const v of group) {
    const code = v.fuel === "DIESEL" ? "D" : v.fuel === "ELECTRIC" ? "EV" : v.fuel === "HYBRID" ? "H" : "P";
    v.trim = `${v.cc}${code}`;
  }
  const seen = new Set();
  for (const v of group) {
    const k = `${v.make}|${v.model}|${v.trim}|${v.year}`;
    if (seen.has(k)) continue;
    seen.add(k);
    outRows.push(v);
  }
}

stats.kept = outRows.length;

// Write CSV in the existing importer schema.
const esc = (s) => (/[",\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
const csvLines = [DUTY_CRSP_CSV_HEADERS.join(",")];
for (const r of outRows) {
  csvLines.push(
    [
      r.make, r.model, r.trim || "", r.year, r.cc, r.fuel, r.body || "",
      r.crsp, `KRA CRSP July 2025 schedule (official). Calculator data.`,
    ].map(esc).join(",")
  );
}
mkdirSync(dirname(OUT_CSV), { recursive: true });
writeFileSync(OUT_CSV, csvLines.join("\n") + "\n", "utf8");

console.log(`Parsed sheet rows:        ${stats.total}`);
console.log(`Skipped (bad fuel):       ${stats.badFuel}`);
console.log(`Skipped (bad engine cc):  ${stats.badCC}`);
console.log(`Skipped (bad CRSP):       ${stats.badCrsp}`);
console.log(`Skipped (non-passenger):  ${stats.excludedBody}`);
console.log(`Deduped variants:         ${stats.deduped}`);
console.log(`Unique CRSP vehicles:     ${vehicles.size}`);
console.log(`Years expanded:           ${oldestImportable}–${currentYear} (${YEARS.length})`);
console.log(`CSV rows written:         ${outRows.length} → ${OUT_CSV.replace(`${ROOT}/`, "")}`);

if (!doImport) {
  console.log("\nDone (no DB write). Re-run with --import to upsert into DutyVehicle.");
  process.exit(0);
}

// ── import through the existing pipeline ────────────────────────────────
// Operator-provided env (e.g. CI DATABASE_URL secret) must win over .env files.
const OPERATOR_KEYS = new Set(Object.keys(process.env));
function applyEnvFile(filename, overridesExisting) {
  const p = resolve(ROOT, filename);
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!key) continue;
    if (OPERATOR_KEYS.has(key)) continue;
    if (!overridesExisting && process.env[key] !== undefined) continue;
    process.env[key] = val;
  }
}
applyEnvFile(".env", false);
applyEnvFile(".env.local", true);

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const { rows: parsedRows, errors } = parseDutyCrspCsv(readFileSync(OUT_CSV, "utf8"));
if (errors.length) {
  console.warn(`\nParse warnings: ${errors.length} (first 5)`);
  for (const e of errors.slice(0, 5)) console.warn(`  line ${e.line}: ${e.message}`);
}
console.log(`\nImporter accepted: ${parsedRows.length} rows`);

const result = await upsertDutyCrspRows(prisma, parsedRows, { source: SOURCE_TAG, dryRun });
console.log(`Upserted: ${result.upserted}, unchanged: ${result.unchanged ?? 0}, skipped: ${result.skipped}${dryRun ? " (dry run)" : ""}`);
if (result.rowErrors?.length) {
  console.warn(`Row errors: ${result.rowErrors.length} (first 5)`);
  for (const e of result.rowErrors.slice(0, 5)) console.warn(`  ${e.message}`);
}

await prisma.$disconnect();
