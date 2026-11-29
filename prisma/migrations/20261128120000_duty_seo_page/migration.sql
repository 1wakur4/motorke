-- Duty SEO page gating: DutyVehicle.seoPage distinguishes calculator-only CRSP
-- rows (false) from rows that have a public /duty/<slug> page (true).
-- Idempotent; applied by the deploy workflow via `prisma db execute`.

-- AlterTable
ALTER TABLE "duty_vehicles" ADD COLUMN IF NOT EXISTS "seoPage" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: every currently-active vehicle already has a live /duty/<slug>
-- page EXCEPT official KRA-import rows, which stay gated (seoPage=false) and
-- are published only by scripts/duty-demand-report.mjs. The deploy pipeline
-- re-applies every migration on every push, so this guard must stay.
UPDATE "duty_vehicles" SET "seoPage" = true WHERE "active" = true AND "seoPage" = false AND ("source" IS NULL OR "source" NOT LIKE 'kra-crsp%');

-- CreateIndex
CREATE INDEX IF NOT EXISTS "duty_vehicles_seoPage_idx" ON "duty_vehicles"("seoPage");
