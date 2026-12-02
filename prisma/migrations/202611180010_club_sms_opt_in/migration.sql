ALTER TABLE "ClubCreator" ADD COLUMN "smsOptIn" BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX "ClubJob_type_startsAt_idx" ON "ClubJob"("type", "startsAt");
CREATE INDEX "ClubJobAssignment_submittedAt_idx" ON "ClubJobAssignment"("submittedAt");
CREATE INDEX "ClubPayment_status_paidAt_idx" ON "ClubPayment"("status", "paidAt");
