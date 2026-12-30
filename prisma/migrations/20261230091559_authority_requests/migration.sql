-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('BANK', 'AUTHORITY');

-- AlterEnum
ALTER TYPE "ReservationStatus" ADD VALUE 'DECLINED';

-- DropForeignKey
ALTER TABLE "StaffUser" DROP CONSTRAINT "StaffUser_bloodBankId_fkey";

-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "hospital" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN     "decidedAt" TIMESTAMPTZ(3),
ADD COLUMN     "decidedById" INTEGER,
ADD COLUMN     "declineReason" TEXT;

-- AlterTable
ALTER TABLE "StaffUser" ADD COLUMN     "role" "StaffRole" NOT NULL DEFAULT 'BANK',
ALTER COLUMN "bloodBankId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffUser" ADD CONSTRAINT "StaffUser_bloodBankId_fkey" FOREIGN KEY ("bloodBankId") REFERENCES "BloodBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The authority has no blood bank; everyone else must have one.
ALTER TABLE "StaffUser" ADD CONSTRAINT "StaffUser_role_bank_check" CHECK (("role" = 'AUTHORITY') = ("bloodBankId" IS NULL));
