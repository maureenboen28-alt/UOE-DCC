CREATE TYPE "ClubEquipmentStatus" AS ENUM ('AVAILABLE', 'CHECKED_OUT', 'DAMAGED', 'RETIRED');
CREATE TABLE "ClubEquipment" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "serial" TEXT,
  "status" "ClubEquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubEquipment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ClubEquipment_status_name_idx" ON "ClubEquipment"("status", "name");
CREATE TABLE "ClubEquipmentLog" (
  "id" TEXT NOT NULL,
  "equipmentId" TEXT NOT NULL,
  "creatorId" TEXT,
  "action" TEXT NOT NULL,
  "notes" TEXT,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubEquipmentLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubEquipmentLog_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "ClubEquipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubEquipmentLog_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "ClubCreator"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ClubEquipmentLog_equipmentId_occurredAt_idx" ON "ClubEquipmentLog"("equipmentId", "occurredAt");
CREATE INDEX "ClubEquipmentLog_creatorId_occurredAt_idx" ON "ClubEquipmentLog"("creatorId", "occurredAt");
