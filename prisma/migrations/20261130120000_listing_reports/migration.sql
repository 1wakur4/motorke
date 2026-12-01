-- Open self-posting + active moderation.
--
-- Two things this unlocks:
--   1. `dealers.active` — admins can suspend a seller and the stock actually
--      comes down. Before this, `users.active` was set by the admin toggle but
--      no listing query ever read it, so a ban was cosmetic.
--   2. `reports` — "report this listing" becomes a row with a reason and a
--      status instead of an email in a shared inbox, so the queue can be worked
--      and a repeat offender is visible as a count rather than as memory.
--
-- Idempotent; applied by the deploy workflow via `prisma db execute`.

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "ReportReason" AS ENUM (
    'SCAM','STOLEN_PHOTOS','FAKE_LISTING','SELLER_UNRESPONSIVE','PROHIBITED_ITEM','ALREADY_SOLD','OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReportStatus" AS ENUM ('NEW','ACTING','DISMISSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AlterTable
ALTER TABLE "dealers" ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT TRUE;

-- CreateTable
CREATE TABLE IF NOT EXISTS "reports" (
  "id" TEXT NOT NULL,
  "carId" TEXT NOT NULL,
  "reason" "ReportReason" NOT NULL,
  "details" TEXT,
  "status" "ReportStatus" NOT NULL DEFAULT 'NEW',
  "reporterId" TEXT,
  "contactEmail" TEXT,
  "handledById" TEXT,
  "handledAt" TIMESTAMP(3),
  "adminNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "reports"
    ADD CONSTRAINT "reports_carId_fkey" FOREIGN KEY ("carId")
    REFERENCES "cars"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "reports"
    ADD CONSTRAINT "reports_reporterId_fkey" FOREIGN KEY ("reporterId")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "reports_status_createdAt_idx" ON "reports"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "reports_carId_idx" ON "reports"("carId");
