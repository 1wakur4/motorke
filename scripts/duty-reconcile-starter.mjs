#!/usr/bin/env node
/**
 * Reconcile starter-catalog duty pages with the official KRA CRSP import.
 *
 * Starter pages (live /duty SEO pages that are not official KRA rows) carry
 * ILLUSTRATIVE CRSP values. After importing the official schedule (scripts/import-kra-crsp.mjs), match
 * each starter row to its closest official row — same make, same year, same
 * fuel, engineCC within ±10%, and starter model+trim tokens forming a SUBSET
 * of the official model tokens ("Prado TX" ⊆ "Land Cruiser Prado TX") — then
 * adopt the official CRSP so indexed pages show real numbers.
 *
 *   node scripts/duty-reconcile-starter.mjs           # report only
 *   node scripts/duty-reconcile-starter.mjs --apply   # write updates
 */
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

// Operator-provided env (e.g. CI DATABASE_URL) wins over .env files.
const ROOT = process.cwd();
const OPERATOR_KEYS = new Set(Object.keys(process.env));
function applyEnvFile(filename) {
  const p = path.resolve(ROOT, filename);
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
    if (!key || OPERATOR_KEYS.has(key)) continue;
    process.env[key] = val;
  }
}
applyEnvFile(".env");
applyEnvFile(".env.local");

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

function tokenSet(s) {
  return new Set(String(s || "").toLowerCase().match(/[a-z]+|[0-9]+/g) || []);
}

function subset(a, b) {
  for (const t of a) if (!b.has(t)) return false;
  return true;
}

function extraTokens(a, b) {
  let n = 0;
  for (const t of a) if (!b.has(t)) n += 1;
  return n;
}

async function main() {
  // Starter pages = everything currently published that is NOT one of the
  // freshly imported official rows. (Starter `source` strings vary by how the
  // original import was invoked — `csv:starter-catalog`,
  // `csv:data/duty-crsp/starter-catalog.csv`, `seed` — so exclude by the
  // known-official prefix instead of guessing starter spellings.)
  const starters = await prisma.dutyVehicle.findMany({
    where: {
      seoPage: true,
      NOT: { source: { startsWith: "kra-crsp" } },
    },
    orderBy: [{ make: "asc" }, { year: "asc" }],
  });

  const officials = await prisma.dutyVehicle.findMany({
    where: {
      OR: [
        { source: { startsWith: "kra-crsp" } },
        { notes: { contains: "KRA CRSP July 2025" } },
      ],
    },
    select: {
      make: true, model: true, trim: true, year: true,
      engineCC: true, fuelType: true, crspKes: true, slug: true,
    },
  });

  const byMakeYear = new Map();
  for (const o of officials) {
    const key = `${o.make.toLowerCase()}|${o.year}`;
    if (!byMakeYear.has(key)) byMakeYear.set(key, []);
    byMakeYear.get(key).push(o);
  }

  const matched = [];
  const unmatched = [];

  for (const s of starters) {
    const sTokens = new Set([...tokenSet(s.model), ...tokenSet(s.trim)]);
    const candidates = (byMakeYear.get(`${s.make.toLowerCase()}|${s.year}`) || []).filter(
      (o) =>
        o.fuelType === s.fuelType &&
        Math.abs((o.engineCC || 0) - (s.engineCC || 0)) <= Math.max(150, (s.engineCC || 0) * 0.1) &&
        sTokens.size > 0 &&
        subset(sTokens, tokenSet(o.model)),
    );
    if (!candidates.length) {
      unmatched.push(s);
      continue;
    }
    // Closest variant: fewest official model tokens not present in the starter row.
    candidates.sort((a, b) => {
      const ea = extraTokens(tokenSet(a.model), sTokens);
      const eb = extraTokens(tokenSet(b.model), sTokens);
      return ea - eb || b.crspKes - a.crspKes;
    });
    const best = candidates[0];
    if (best.crspKes !== s.crspKes) {
      matched.push({ starter: s, official: best });
      if (apply) {
        await prisma.dutyVehicle.update({
          where: { id: s.id },
          data: {
            crspKes: best.crspKes,
            notes: `CRSP reconciled to official KRA July-2025 row "${best.slug}".`,
          },
        });
      }
    }
  }

  console.log(`Starter pages: ${starters.length}`);
  console.log(`Matched${apply ? " & updated" : " (dry run)"}: ${matched.length}`);
  for (const m of matched.slice(0, 40)) {
    console.log(
      `  ${m.starter.slug}: ${m.starter.crspKes.toLocaleString()} → ${m.official.crspKes.toLocaleString()} (via ${m.official.slug})`,
    );
  }
  console.log(`Unmatched (kept illustrative): ${unmatched.length}`);
  for (const u of unmatched.slice(0, 20)) {
    console.log(`  ${u.slug} (${u.model} ${u.trim || "-"} ${u.year})`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
