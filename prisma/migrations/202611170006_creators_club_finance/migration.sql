CREATE TYPE "ClubExpenseStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PAID');

CREATE TABLE "ClubBudget" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "fiscalYear" INTEGER NOT NULL,
  "allocated" INTEGER NOT NULL,
  "category" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubBudget_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubBudget_allocated_check" CHECK ("allocated" >= 0)
);
CREATE UNIQUE INDEX "ClubBudget_name_fiscalYear_key" ON "ClubBudget"("name", "fiscalYear");
CREATE INDEX "ClubBudget_fiscalYear_category_idx" ON "ClubBudget"("fiscalYear", "category");

CREATE TABLE "ClubExpense" (
  "id" TEXT NOT NULL,
  "budgetId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "receiptUrl" TEXT,
  "status" "ClubExpenseStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubExpense_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubExpense_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "ClubExpense_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "ClubBudget"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubExpense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubExpense_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ClubExpense_budgetId_status_createdAt_idx" ON "ClubExpense"("budgetId", "status", "createdAt");
CREATE INDEX "ClubExpense_createdById_createdAt_idx" ON "ClubExpense"("createdById", "createdAt");
CREATE INDEX "ClubExpense_approvedById_approvedAt_idx" ON "ClubExpense"("approvedById", "approvedAt");
