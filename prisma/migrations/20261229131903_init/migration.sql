-- CreateEnum
CREATE TYPE "Component" AS ENUM ('WHOLE_BLOOD', 'RED_CELLS', 'PLATELETS', 'PLASMA');

-- CreateEnum
CREATE TYPE "Urgency" AS ENUM ('EMERGENCY', 'NORMAL');

-- CreateEnum
CREATE TYPE "LocationSource" AS ENUM ('DIRECTORY', 'ESTIMATED_PIN', 'ESTIMATED_CITY', 'ESTIMATED_DISTRICT');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'RELEASED', 'EXPIRED');

-- CreateTable
CREATE TABLE "BloodBank" (
    "id" SERIAL NOT NULL,
    "sourceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "pincode" TEXT,
    "phone" TEXT NOT NULL,
    "helpline" TEXT,
    "category" TEXT,
    "openingHours" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "locationSource" "LocationSource" NOT NULL,

    CONSTRAINT "BloodBank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Stock" (
    "id" SERIAL NOT NULL,
    "bloodBankId" INTEGER NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "component" "Component" NOT NULL,
    "unitsOnHand" INTEGER NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Request" (
    "id" SERIAL NOT NULL,
    "patientName" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "component" "Component" NOT NULL,
    "units" INTEGER NOT NULL,
    "urgency" "Urgency" NOT NULL,
    "locationLabel" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reservation" (
    "id" SERIAL NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "requestId" INTEGER NOT NULL,
    "stockId" INTEGER NOT NULL,
    "units" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffUser" (
    "id" SERIAL NOT NULL,
    "bloodBankId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockChange" (
    "id" SERIAL NOT NULL,
    "stockId" INTEGER NOT NULL,
    "staffId" INTEGER NOT NULL,
    "change" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BloodBank_sourceId_key" ON "BloodBank"("sourceId");

-- CreateIndex
CREATE INDEX "BloodBank_latitude_longitude_idx" ON "BloodBank"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "BloodBank_pincode_idx" ON "BloodBank"("pincode");

-- CreateIndex
CREATE INDEX "Stock_component_bloodGroup_idx" ON "Stock"("component", "bloodGroup");

-- CreateIndex
CREATE UNIQUE INDEX "Stock_bloodBankId_component_bloodGroup_key" ON "Stock"("bloodBankId", "component", "bloodGroup");

-- CreateIndex
CREATE INDEX "Request_contactPhone_idx" ON "Request"("contactPhone");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_referenceCode_key" ON "Reservation"("referenceCode");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_requestId_key" ON "Reservation"("requestId");

-- CreateIndex
CREATE INDEX "Reservation_stockId_status_expiresAt_idx" ON "Reservation"("stockId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "StaffUser_email_key" ON "StaffUser"("email");

-- AddForeignKey
ALTER TABLE "Stock" ADD CONSTRAINT "Stock_bloodBankId_fkey" FOREIGN KEY ("bloodBankId") REFERENCES "BloodBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "Stock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffUser" ADD CONSTRAINT "StaffUser_bloodBankId_fkey" FOREIGN KEY ("bloodBankId") REFERENCES "BloodBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockChange" ADD CONSTRAINT "StockChange_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "Stock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockChange" ADD CONSTRAINT "StockChange_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Last line of defence behind the application checks
ALTER TABLE "Stock" ADD CONSTRAINT "Stock_units_check" CHECK ("unitsOnHand" >= 0),
  ADD CONSTRAINT "Stock_group_check" CHECK ("bloodGroup" IN ('O+','O-','A+','A-','B+','B-','AB+','AB-'));
ALTER TABLE "Request" ADD CONSTRAINT "Request_units_check" CHECK (units > 0),
  ADD CONSTRAINT "Request_group_check" CHECK ("bloodGroup" IN ('O+','O-','A+','A-','B+','B-','AB+','AB-'));
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_units_check" CHECK (units > 0);
