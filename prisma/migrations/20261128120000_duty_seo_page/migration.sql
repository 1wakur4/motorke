-- Duty SEO page gating: DutyVehicle.seoPage distinguishes calculator-only CRSP
-- rows (false) from rows that have a public /duty/<slug> page (true).
-- Idempotent; applied by the deploy workflow via `prisma db execute`.

-- AlterTable
ALTER TABLE "duty_vehicles" ADD COLUMN IF NOT EXISTS "seoPage" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: every currently-active vehicle already has a live /duty/<slug> page.
UPDATE "duty_vehicles" SET "seoPage" = true WHERE "active" = true AND "seoPage" = false;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "duty_vehicles_seoPage_idx" ON "duty_vehicles"("seoPage");
