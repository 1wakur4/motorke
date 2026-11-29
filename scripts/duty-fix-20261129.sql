-- ONE-TIME fix (2026-11-29): the unguarded backfill in
-- 20261128120000_duty_seo_page/migration.sql was re-applied by later deploys
-- and flipped the freshly imported KRA CRSP rows (all created 2026-11-29,
-- source 'kra-crsp-%') to seoPage=true, publishing ~33k pages to the sitemap.
-- The migration is now guarded; this reverts the accidental flips.
--
-- Rows that legitimately have pages keep seoPage=true:
--   - starter pages (source not kra-crsp-*)
--   - starter-slug collisions updated by the import (old createdAt)
-- Do NOT re-run after publishing pages via duty-demand-report.mjs — it would
-- unpublish them. That's why it is a separate one-time file, not a migration.

UPDATE "duty_vehicles"
SET "seoPage" = false
WHERE "source" LIKE 'kra-crsp%'
  AND "seoPage" = true
  AND "createdAt" >= '2026-11-29T00:00:00Z';
