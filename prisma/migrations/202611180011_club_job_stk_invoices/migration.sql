CREATE TYPE "ClubJobInvoiceStatus" AS ENUM ('OPEN', 'PROCESSING', 'PAID', 'FAILED', 'DISPUTED');

CREATE TABLE "ClubJobInvoice" (
  "id" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "status" "ClubJobInvoiceStatus" NOT NULL DEFAULT 'OPEN',
  "phone" TEXT,
  "merchantRequestId" TEXT,
  "checkoutRequestId" TEXT,
  "mpesaReceipt" TEXT,
  "paidAt" TIMESTAMP(3),
  "resultCode" INTEGER,
  "resultDescription" TEXT,
  "rawCallback" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubJobInvoice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubJobInvoice_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "ClubJobInvoice_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ClubJob"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClubJobInvoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ClubJobInvoice_jobId_key" ON "ClubJobInvoice"("jobId");
CREATE UNIQUE INDEX "ClubJobInvoice_tokenHash_key" ON "ClubJobInvoice"("tokenHash");
CREATE UNIQUE INDEX "ClubJobInvoice_checkoutRequestId_key" ON "ClubJobInvoice"("checkoutRequestId");
CREATE UNIQUE INDEX "ClubJobInvoice_mpesaReceipt_key" ON "ClubJobInvoice"("mpesaReceipt");
CREATE INDEX "ClubJobInvoice_status_updatedAt_idx" ON "ClubJobInvoice"("status", "updatedAt");
CREATE INDEX "ClubJobInvoice_createdById_createdAt_idx" ON "ClubJobInvoice"("createdById", "createdAt");
