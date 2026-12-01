-- Take-down notices + dealer verification by location and hours.
--
--   1. cars.removedReason / removedAt / removedBy — a listing that leaves the
--      site for a rule violation can say so out loud. Before this, a take-down
--      looked exactly like a sale (available = false) and the only trace was
--      free text in moderationNote.
--   2. dealers.openHours — the second half of verifying a dealer. An exact pin
--      already exists (lat/lng/address); without hours a buyer still cannot
--      tell whether anyone is there when they drive out.
--
-- Idempotent; applied by the deploy workflow via `prisma db execute`.

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "RemovalReason" AS ENUM (
    'PHOTO_THEFT',
    'FAKE_LISTING',
    'PROHIBITED_ITEM',
    'MISLEADING_PRICE',
    'SELLER_UNRESPONSIVE',
    'DUPLICATE_LISTING',
    'DOCUMENTS_MISMATCH',
    'ACCOUNT_SUSPENDED',
    'POLICY_OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AlterTable
ALTER TABLE "cars" ADD COLUMN IF NOT EXISTS "removedReason" "RemovalReason";
ALTER TABLE "cars" ADD COLUMN IF NOT EXISTS "removedAt" TIMESTAMP(3);
ALTER TABLE "cars" ADD COLUMN IF NOT EXISTS "removedBy" TEXT;

ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "openHours" JSONB;
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "hoursUpdatedAt" TIMESTAMP(3);

-- Backfill: rows already hidden by moderation are almost all rejections, so
-- give them a code instead of leaving the notice blank.
UPDATE "cars"
   SET "removedReason" = 'POLICY_OTHER',
       "removedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
 WHERE "available" = false
   AND "soldAt" IS NULL
   AND "listingStatus" = 'REJECTED'
   AND "removedReason" IS NULL;

CREATE INDEX IF NOT EXISTS "cars_removedAt_idx" ON "cars"("removedAt");
