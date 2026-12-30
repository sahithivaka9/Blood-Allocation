-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Component" ADD VALUE 'SINGLE_DONOR_PLATELETS';
ALTER TYPE "Component" ADD VALUE 'CRYOPRECIPITATE';

-- DropIndex
DROP INDEX "BloodBank_latitude_longitude_idx";

-- AlterTable
ALTER TABLE "BloodBank" ADD COLUMN     "live" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stateCode" INTEGER,
ADD COLUMN     "stockReportedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Stock" ADD COLUMN     "staffUpdatedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "StateSync" (
    "stateCode" INTEGER NOT NULL,
    "startedAt" TIMESTAMPTZ(3),
    "fetchedAt" TIMESTAMPTZ(3),
    "failedAt" TIMESTAMPTZ(3),

    CONSTRAINT "StateSync_pkey" PRIMARY KEY ("stateCode")
);

-- CreateIndex
CREATE INDEX "BloodBank_live_latitude_longitude_idx" ON "BloodBank"("live", "latitude", "longitude");
