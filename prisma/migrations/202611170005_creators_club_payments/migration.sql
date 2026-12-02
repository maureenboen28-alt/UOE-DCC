CREATE TYPE "ClubPayoutBatchStatus" AS ENUM ('PENDING_APPROVAL', 'QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL_FAILED', 'CANCELLED');
CREATE TYPE "ClubPayoutTaskStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TYPE "ClubIncomingPaymentStatus" AS ENUM ('MATCHED', 'UNMATCHED', 'DUPLICATE');

ALTER TABLE "ClubJob" ADD COLUMN "referenceCode" TEXT;
UPDATE "ClubJob" SET "referenceCode" = 'CC-' || upper(right("id", 8)) WHERE "referenceCode" IS NULL;
ALTER TABLE "ClubJob" ALTER COLUMN "referenceCode" SET NOT NULL;
CREATE UNIQUE INDEX "ClubJob_referenceCode_key" ON "ClubJob"("referenceCode");

ALTER TABLE "ClubPayment"
  ADD COLUMN "payoutBatchId" TEXT,
  ADD COLUMN "conversationId" TEXT,
  ADD COLUMN "originatorConversationId" TEXT,
  ADD COLUMN "resultCode" INTEGER,
  ADD COLUMN "resultDescription" TEXT,
  ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "ClubPayment_conversationId_key" ON "ClubPayment"("conversationId");
CREATE UNIQUE INDEX "ClubPayment_originatorConversationId_key" ON "ClubPayment"("originatorConversationId");

CREATE TABLE "ClubPayoutBatch" (
  "id" TEXT NOT NULL,
  "totalAmount" INTEGER NOT NULL,
  "status" "ClubPayoutBatchStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  "initiatedById" TEXT NOT NULL,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubPayoutBatch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubPayoutBatch_totalAmount_check" CHECK ("totalAmount" > 0),
  CONSTRAINT "ClubPayoutBatch_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubPayoutBatch_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ClubPayoutBatch_status_createdAt_idx" ON "ClubPayoutBatch"("status", "createdAt");
CREATE INDEX "ClubPayoutBatch_initiatedById_createdAt_idx" ON "ClubPayoutBatch"("initiatedById", "createdAt");
CREATE INDEX "ClubPayoutBatch_approvedById_approvedAt_idx" ON "ClubPayoutBatch"("approvedById", "approvedAt");
ALTER TABLE "ClubPayment" ADD CONSTRAINT "ClubPayment_payoutBatchId_fkey" FOREIGN KEY ("payoutBatchId") REFERENCES "ClubPayoutBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ClubPayoutTask" (
  "id" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "status" "ClubPayoutTaskStatus" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubPayoutTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubPayoutTask_paymentId_key" UNIQUE ("paymentId"),
  CONSTRAINT "ClubPayoutTask_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ClubPayoutBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClubPayoutTask_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "ClubPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ClubPayoutTask_status_nextAttemptAt_createdAt_idx" ON "ClubPayoutTask"("status", "nextAttemptAt", "createdAt");
CREATE INDEX "ClubPayoutTask_batchId_status_idx" ON "ClubPayoutTask"("batchId", "status");

CREATE TABLE "ClubIncomingPayment" (
  "id" TEXT NOT NULL,
  "mpesaReceipt" TEXT NOT NULL,
  "payer" TEXT,
  "amount" INTEGER NOT NULL,
  "accountReference" TEXT NOT NULL,
  "matchedJobId" TEXT,
  "status" "ClubIncomingPaymentStatus" NOT NULL DEFAULT 'UNMATCHED',
  "rawCallback" JSONB,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubIncomingPayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubIncomingPayment_amount_check" CHECK ("amount" >= 0),
  CONSTRAINT "ClubIncomingPayment_mpesaReceipt_key" UNIQUE ("mpesaReceipt"),
  CONSTRAINT "ClubIncomingPayment_matchedJobId_fkey" FOREIGN KEY ("matchedJobId") REFERENCES "ClubJob"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ClubIncomingPayment_status_receivedAt_idx" ON "ClubIncomingPayment"("status", "receivedAt");
CREATE INDEX "ClubIncomingPayment_matchedJobId_receivedAt_idx" ON "ClubIncomingPayment"("matchedJobId", "receivedAt");
CREATE INDEX "ClubIncomingPayment_accountReference_receivedAt_idx" ON "ClubIncomingPayment"("accountReference", "receivedAt");
CREATE TYPE "ClubPayoutAttemptStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED', 'DISPUTED');
CREATE TABLE "ClubPayoutAttempt" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "attemptNumber" INTEGER NOT NULL,
  "conversationId" TEXT,
  "originatorConversationId" TEXT,
  "mpesaReceipt" TEXT,
  "status" "ClubPayoutAttemptStatus" NOT NULL DEFAULT 'PROCESSING',
  "amount" INTEGER,
  "resultCode" INTEGER,
  "resultDescription" TEXT,
  "rawCallback" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubPayoutAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubPayoutAttempt_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ClubPayoutTask"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubPayoutAttempt_conversationId_key" ON "ClubPayoutAttempt"("conversationId");
CREATE UNIQUE INDEX "ClubPayoutAttempt_originatorConversationId_key" ON "ClubPayoutAttempt"("originatorConversationId");
CREATE UNIQUE INDEX "ClubPayoutAttempt_mpesaReceipt_key" ON "ClubPayoutAttempt"("mpesaReceipt");
CREATE UNIQUE INDEX "ClubPayoutAttempt_taskId_attemptNumber_key" ON "ClubPayoutAttempt"("taskId", "attemptNumber");
CREATE INDEX "ClubPayoutAttempt_status_createdAt_idx" ON "ClubPayoutAttempt"("status", "createdAt");
