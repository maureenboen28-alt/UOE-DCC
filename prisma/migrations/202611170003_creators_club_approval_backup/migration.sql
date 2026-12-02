ALTER TYPE "ClubJobStatus" ADD VALUE 'PENDING_APPROVAL';

ALTER TABLE "ClubJobAssignment"
ADD CONSTRAINT "ClubJobAssignment_backupCreatorId_fkey"
FOREIGN KEY ("backupCreatorId") REFERENCES "ClubCreator"("id")
ON DELETE SET NULL ON UPDATE CASCADE;