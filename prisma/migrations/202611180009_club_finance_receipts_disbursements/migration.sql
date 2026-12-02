CREATE TYPE "ClubBudgetSource" AS ENUM ('SCHOOL', 'SPONSOR', 'EVENT', 'MEMBERSHIP', 'CLIENT');
ALTER TABLE "ClubBudget" ADD COLUMN "source" "ClubBudgetSource" NOT NULL DEFAULT 'SCHOOL';
ALTER TABLE "ClubBudget" ADD COLUMN "periodStart" TIMESTAMP(3);
ALTER TABLE "ClubBudget" ADD COLUMN "periodEnd" TIMESTAMP(3);
ALTER TABLE "ClubExpense" ADD COLUMN "receiptStorageKey" TEXT;
ALTER TABLE "ClubExpense" ADD COLUMN "receiptFileName" TEXT;
ALTER TABLE "ClubExpense" ADD COLUMN "receiptContentType" TEXT;
ALTER TABLE "ClubExpense" ADD COLUMN "receiptSizeBytes" INTEGER;
CREATE TABLE "ClubBudgetAllocation" (
  "id" TEXT NOT NULL,
  "budgetId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubBudgetAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubBudgetAllocation_amount_check" CHECK ("amount" >= 0),
  CONSTRAINT "ClubBudgetAllocation_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "ClubBudget"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubBudgetAllocation_budgetId_category_key" ON "ClubBudgetAllocation"("budgetId", "category");
CREATE INDEX "ClubBudgetAllocation_category_createdAt_idx" ON "ClubBudgetAllocation"("category", "createdAt");
CREATE TABLE "ClubSchoolDisbursement" (
  "id" TEXT NOT NULL,
  "budgetId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "purpose" TEXT NOT NULL,
  "reference" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL,
  "recordedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubSchoolDisbursement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubSchoolDisbursement_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "ClubSchoolDisbursement_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "ClubBudget"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubSchoolDisbursement_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ClubSchoolDisbursement_budgetId_receivedAt_idx" ON "ClubSchoolDisbursement"("budgetId", "receivedAt");
CREATE INDEX "ClubSchoolDisbursement_recordedById_createdAt_idx" ON "ClubSchoolDisbursement"("recordedById", "createdAt");
