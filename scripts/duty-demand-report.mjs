#!/usr/bin/env node
/**
 * Duty SEO page demand report.
 *
 * Ranks DutyVehicle rows (make/model/year) by real demand so /duty/<slug>
 * pages are published where they'll be used — not all ~33k at once.
 *
 *   node scripts/duty-demand-report.mjs            # top 50, no writes
 *   node scripts/duty-demand-report.mjs --enable 300  # flip seoPage=true for top N
 *
 * Signals (weights are arbitrary but documented):
 *   - DutyCalculation: anonymous calculator searches for make/model/year  ×3
 *   - Live inventory: available cars of that make/model/year on the site    ×2
 *   - Google Search Console: impressions on queries containing the model
 *     (latest sync, dimension=query)                                        ÷10
 *   - Site search log: queries containing make+model                        ×1
 *
 * Rows already published (seoPage=true) are excluded from candidates.
 */
import { resolve } from "node:path";

const ROOT = process.cwd();

const { readFileSync, existsSync } = await import("node:fs");
async function loadEnv() {
  // Respect an explicit DATABASE_URL/DIRECT_URL from the caller's environment;
  // only fill in variables that aren't already set.
  const files = [".env", ".env.local"];
  for (const f of files) {
    const p = resolve(ROOT, f);
    if (!existsSync(p)) continue;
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
      if (process.env[key] !== undefined) continue; // never override the caller
      process.env[key] = val;
    }
  }
}
await loadEnv();

const { PrismaClient } = await import("@prisma/client");
const db = new PrismaClient();

const args = process.argv.slice(2);
const enableIdx = args.indexOf("--enable");
const enableTop = enableIdx === -1 ? 0 : Number(args[enableIdx + 1] || 300);

const currentYear = new Date().getFullYear();
const oldest = currentYear - 8;

const [candidates, publishedRows, calcs, inventory, gscQueries, searchQueries] = await Promise.all([
  db.dutyVehicle.findMany({
    where: { active: true, seoPage: false, year: { gte: oldest } },
    select: { id: true, slug: true, make: true, model: true, trim: true, year: true },
  }),
  db.dutyVehicle.findMany({
    where: { active: true, seoPage: true },
    select: { make: true, model: true, trim: true, year: true },
  }),
  db.dutyCalculation.findMany({
    where: { createdAt: { gte: new Date(Date.now() - 180 * 24 * 3600 * 1000) } },
    select: { make: true, model: true, year: true },
  }),
  db.car.groupBy({
    by: ["make", "model", "year"],
    where: { available: true },
    _count: { _all: true },
  }),
  // Latest GSC query rows — impressions for queries mentioning duty/tax.
  (async () => {
    const latest = await db.seoGscSync.findFirst({ orderBy: { startedAt: "desc" } });
    if (!latest) return [];
    return db.seoGscRow.findMany({
      where: { syncId: latest.id, dimension: "query" },
      select: { key: true, impressions: true },
      take: 20000,
    });
  })().catch(() => []),
  db.searchQueryLog.groupBy({
    by: ["normalized"],
    _count: { _all: true },
    orderBy: { _count: { normalized: "desc" } },
    take: 5000,
  }).catch(() => []),
]);

// ── aggregate signals ───────────────────────────────────────────────────
const norm = (s) => String(s || "").toLowerCase().trim();

// Dedupe: skip candidate rows already covered by a published page for the
// same make+year (model/trim token sets overlapping in either direction —
// "Prado TX" page covers "Land Cruiser Prado TX" rows).
const tokens = (s) =>
  new Set(String(s || "").toLowerCase().match(/[a-z]+|[0-9]+/g) || []);
const overlaps = (a, b) => {
  let ab = 0;
  let ba = 0;
  for (const t of a) if (b.has(t)) ab += 1;
  for (const t of b) if (a.has(t)) ba += 1;
  return ab === a.size || ba === b.size;
};
const publishedByKey = new Map();
for (const p of publishedRows) {
  const k = `${norm(p.make)}|${p.year}`;
  if (!publishedByKey.has(k)) publishedByKey.set(k, []);
  publishedByKey.get(k).push(new Set([...tokens(p.model), ...tokens(p.trim)]));
}
const deduped = candidates.filter((c) => {
  const pub = publishedByKey.get(`${norm(c.make)}|${c.year}`) || [];
  const ct = new Set([...tokens(c.model), ...tokens(c.trim)]);
  return !pub.some((pt) => overlaps(ct, pt));
});
const droppedDupes = candidates.length - deduped.length;

// Unique make|model pairs — signal matching runs per pair, not per row.
const uniquePairs = [...new Set(deduped.map((c) => `${norm(c.make)}|${norm(c.model)}`))].map((k) => {
  const [make, model] = k.split("|");
  return { key: k, make, model };
});

const calcCount = new Map();
const calcByPair = new Map(); // make|model tokens → count (any year)
for (const c of calcs) {
  const k = `${norm(c.make)}|${norm(c.model)}|${c.year ?? ""}`;
  calcCount.set(k, (calcCount.get(k) || 0) + 1);
  const pk = `${norm(c.make)}|${norm(c.model)}`;
  calcByPair.set(pk, (calcByPair.get(pk) || 0) + 1);
}

const stockCount = new Map();
for (const g of inventory) {
  const k = `${norm(g.make)}|${norm(g.model)}`;
  stockCount.set(k, (stockCount.get(k) || 0) + g._count._all);
}

// KRA model strings are verbose ("Land Cruiser Prado TX", "Cx 5 Touring"), so
// exact make|model matching misses inventory/calculator hits for their short
// forms ("Prado TX", "CX-5"). Pre-tokenize both sides and resolve a per-pair
// signal map by SUBSET match: pair tokens ⊆ candidate model tokens.
const pairTokens = (s) => new Set(norm(s).replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean));
const signalByPair = new Map(); // candidate "make|model" → {calc, stock}
{
  const invKeys = [...stockCount.keys()];
  const calcKeys = [...calcByPair.keys()];
  for (const pair of uniquePairs) {
    const ct = pairTokens(pair.model);
    let calc = 0;
    let stock = 0;
    for (const k of invKeys) {
      const [mk, mod] = k.split("|");
      if (mk !== pair.make) continue;
      const it = pairTokens(mod);
      if (it.size && [...it].every((t) => ct.has(t))) stock += stockCount.get(k);
    }
    for (const k of calcKeys) {
      const [mk, mod] = k.split("|");
      if (mk !== pair.make) continue;
      const mt = pairTokens(mod);
      if (mt.size && [...mt].every((t) => ct.has(t))) calc += calcByPair.get(k);
    }
    if (calc || stock) signalByPair.set(pair.key, { calc, stock });
  }
}

const dutyQueries = gscQueries.filter((r) => /duty|tax|import|clearing|crsp|kra/i.test(r.key));
const gscByModel = new Map();
for (const r of dutyQueries) {
  const q = norm(r.key);
  for (const pair of uniquePairs) {
    const m = pair.model;
    if (!m) continue;
    if (q.includes(m) && (!pair.make || q.includes(pair.make) || !/[a-z]{4}/.test(q.replace(m, "")))) {
      const k = pair.key;
      gscByModel.set(k, (gscByModel.get(k) || 0) + r.impressions);
    }
  }
}

const searchByModel = new Map();
for (const s of searchQueries) {
  const q = norm(s.normalized);
  for (const pair of uniquePairs) {
    const m = pair.model;
    if (m && m.length > 2 && q.includes(m)) {
      searchByModel.set(pair.key, (searchByModel.get(pair.key) || 0) + s._count._all);
    }
  }
}

const scored = deduped.map((c) => {
  const ck = `${norm(c.make)}|${norm(c.model)}|${c.year}`;
  const mk = `${norm(c.make)}|${norm(c.model)}`;
  const exact = calcCount.get(ck) || 0;
  const fuzzy = signalByPair.get(mk);
  // fuzzy subset-match already includes the exact pair, so it also covers
  // verbose-vs-short model spellings ("Prado" → "Land Cruiser Prado TX").
  const calc = exact + (fuzzy ? Math.ceil(fuzzy.calc / 2) : 0);
  const stock = fuzzy ? fuzzy.stock : 0;
  const gsc = gscByModel.get(mk) || 0;
  const search = searchByModel.get(mk) || 0;
  return {
    ...c,
    signals: { calc, stock, gsc, search },
    score: calc * 3 + stock * 2 + Math.round(gsc / 10) + search,
  };
});

scored.sort((a, b) => b.score - a.score || b.year - a.year);

const top = scored.slice(0, Math.max(enableTop, 50));
console.log(`Candidates without pages: ${candidates.length}`);
console.log(`Skipped as dupes of live pages: ${droppedDupes}`);
console.log(`GSC duty queries used:    ${dutyQueries.length}`);
console.log("");
console.log("rank  score  calc  stock  gsc  search  slug");
for (let i = 0; i < Math.min(top.length, 50); i += 1) {
  const c = top[i];
  const s = c.signals;
  console.log(
    `${String(i + 1).padStart(4)}  ${String(c.score).padStart(5)}  ${String(s.calc).padStart(4)}  ` +
    `${String(s.stock).padStart(5)}  ${String(s.gsc).padStart(4)}  ${String(s.search).padStart(6)}  ${c.slug}`
  );
}

if (enableTop > 0) {
  const toEnable = scored.filter((c) => c.score > 0).slice(0, enableTop);
  console.log(`\n--enable ${enableTop}: flipping seoPage=true for ${toEnable.length} rows (score > 0 only).`);
  if (!process.argv.includes("--dry-run")) {
    await db.dutyVehicle.updateMany({
      where: { id: { in: toEnable.map((c) => c.id) } },
      data: { seoPage: true },
    });
    console.log("Done. Sitemap will pick them up within its revalidation window.");
  } else {
    console.log("(dry run — nothing written)");
  }
} else {
  console.log("\nNo writes. Re-run with --enable N to publish the top N (score > 0 only).");
}

await db.$disconnect();
