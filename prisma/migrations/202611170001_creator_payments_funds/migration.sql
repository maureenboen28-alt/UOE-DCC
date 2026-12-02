CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'X', 'LINKEDIN', 'OTHER');
CREATE TYPE "FollowerVerificationStatus" AS ENUM ('UNVERIFIED', 'VERIFIED', 'REJECTED');
CREATE TYPE "CreatorOpportunityStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');
CREATE TYPE "CreatorApplicationStatus" AS ENUM ('SUBMITTED', 'SHORTLISTED', 'SELECTED', 'DECLINED', 'WITHDRAWN');
CREATE TYPE "CreatorAssignmentStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUESTED', 'APPROVED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "CreatorCompensationStatus" AS ENUM ('NOT_APPLICABLE', 'DUE', 'PAID');
CREATE TYPE "UniversityFundAllocationStatus" AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE "AllocationCommitmentStatus" AS ENUM ('COMMITTED', 'RELEASED', 'SPENT');

ALTER TABLE "Payment" ADD COLUMN "merchantRequestId" TEXT;
CREATE UNIQUE INDEX "Payment_merchantRequestId_key" ON "Payment"("merchantRequestId");

UPDATE "Setting"
SET "value" = '"University of Eldoret Digital Content Creators Club"'::jsonb,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'clubName' AND "value" = '"Eagles Drama Club"'::jsonb;

UPDATE "Season"
SET "name" = '2026 University of Eldoret Digital Content Creators Club Season',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'season-2026' AND "name" = '2026 Drama Club Season';

ALTER TABLE "FinanceEntry"
  ADD COLUMN "fundAllocationId" TEXT,
  ADD COLUMN "allocationCommitmentId" TEXT,
  ADD COLUMN "creatorAssignmentId" TEXT;

CREATE TABLE "UniversityFundAllocation" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'University of Eldoret',
  "projectName" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "restrictions" TEXT,
  "awardAmount" INTEGER NOT NULL,
  "awardReference" TEXT,
  "awardedAt" TIMESTAMP(3) NOT NULL,
  "expectedReceivedAt" TIMESTAMP(3),
  "status" "UniversityFundAllocationStatus" NOT NULL DEFAULT 'OPEN',
  "productionId" TEXT,
  "festivalId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UniversityFundAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UniversityFundAllocation_awardAmount_check" CHECK ("awardAmount" > 0),
  CONSTRAINT "UniversityFundAllocation_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "Production"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "UniversityFundAllocation_festivalId_fkey" FOREIGN KEY ("festivalId") REFERENCES "Festival"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "UniversityFundAllocation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "UniversityFundAllocation_status_awardedAt_idx" ON "UniversityFundAllocation"("status", "awardedAt");
CREATE INDEX "UniversityFundAllocation_productionId_status_idx" ON "UniversityFundAllocation"("productionId", "status");
CREATE INDEX "UniversityFundAllocation_festivalId_status_idx" ON "UniversityFundAllocation"("festivalId", "status");
CREATE INDEX "UniversityFundAllocation_createdById_idx" ON "UniversityFundAllocation"("createdById");

CREATE TABLE "AllocationCommitment" (
  "id" TEXT NOT NULL,
  "allocationId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "status" "AllocationCommitmentStatus" NOT NULL DEFAULT 'COMMITTED',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AllocationCommitment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AllocationCommitment_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "AllocationCommitment_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "UniversityFundAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "AllocationCommitment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "AllocationCommitment_allocationId_status_createdAt_idx" ON "AllocationCommitment"("allocationId", "status", "createdAt");
CREATE INDEX "AllocationCommitment_createdById_idx" ON "AllocationCommitment"("createdById");

CREATE TABLE "CreatorProfile" (
  "id" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "bio" TEXT,
  "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "availability" TEXT,
  "portfolioUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreatorProfile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CreatorProfile_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CreatorProfile_memberId_key" ON "CreatorProfile"("memberId");
CREATE INDEX "CreatorProfile_updatedAt_idx" ON "CreatorProfile"("updatedAt");

CREATE TABLE "CreatorFollowerAccount" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "platform" "SocialPlatform" NOT NULL,
  "handle" TEXT NOT NULL,
  "submittedFollowerCount" INTEGER NOT NULL,
  "verifiedFollowerCount" INTEGER,
  "verificationStatus" "FollowerVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  "evidenceUrl" TEXT,
  "verificationNote" TEXT,
  "verifiedById" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreatorFollowerAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CreatorFollowerAccount_count_check" CHECK ("submittedFollowerCount" >= 0 AND ("verifiedFollowerCount" IS NULL OR "verifiedFollowerCount" >= 0)),
  CONSTRAINT "CreatorFollowerAccount_verification_check" CHECK (
    ("verificationStatus" = 'VERIFIED' AND "verifiedFollowerCount" IS NOT NULL AND "verifiedById" IS NOT NULL AND "verifiedAt" IS NOT NULL)
    OR ("verificationStatus" = 'UNVERIFIED' AND "verifiedFollowerCount" IS NULL AND "verifiedById" IS NULL AND "verifiedAt" IS NULL)
    OR ("verificationStatus" = 'REJECTED' AND "verifiedFollowerCount" IS NULL AND "verifiedById" IS NOT NULL AND "verifiedAt" IS NOT NULL)
  ),
  CONSTRAINT "CreatorFollowerAccount_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorFollowerAccount_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CreatorFollowerAccount_profileId_platform_key" ON "CreatorFollowerAccount"("profileId", "platform");
CREATE INDEX "CreatorFollowerAccount_platform_verificationStatus_verifiedFollowerCount_idx" ON "CreatorFollowerAccount"("platform", "verificationStatus", "verifiedFollowerCount");
CREATE INDEX "CreatorFollowerAccount_verifiedById_idx" ON "CreatorFollowerAccount"("verifiedById");

CREATE TABLE "CreatorOpportunity" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "projectName" TEXT NOT NULL,
  "brief" TEXT NOT NULL,
  "requiredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "deliverables" TEXT NOT NULL,
  "selectionCriteria" TEXT,
  "deadline" TIMESTAMP(3) NOT NULL,
  "feeMin" INTEGER,
  "feeMax" INTEGER,
  "status" "CreatorOpportunityStatus" NOT NULL DEFAULT 'DRAFT',
  "publishedAt" TIMESTAMP(3),
  "productionId" TEXT,
  "festivalId" TEXT,
  "fundAllocationId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreatorOpportunity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CreatorOpportunity_fee_check" CHECK (
    ("feeMin" IS NULL OR "feeMin" >= 0)
    AND ("feeMax" IS NULL OR "feeMax" >= 0)
    AND ("feeMin" IS NULL OR "feeMax" IS NULL OR "feeMin" <= "feeMax")
  ),
  CONSTRAINT "CreatorOpportunity_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "Production"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorOpportunity_festivalId_fkey" FOREIGN KEY ("festivalId") REFERENCES "Festival"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorOpportunity_fundAllocationId_fkey" FOREIGN KEY ("fundAllocationId") REFERENCES "UniversityFundAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorOpportunity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CreatorOpportunity_status_deadline_idx" ON "CreatorOpportunity"("status", "deadline");
CREATE INDEX "CreatorOpportunity_productionId_status_idx" ON "CreatorOpportunity"("productionId", "status");
CREATE INDEX "CreatorOpportunity_festivalId_status_idx" ON "CreatorOpportunity"("festivalId", "status");
CREATE INDEX "CreatorOpportunity_fundAllocationId_status_idx" ON "CreatorOpportunity"("fundAllocationId", "status");
CREATE INDEX "CreatorOpportunity_createdById_idx" ON "CreatorOpportunity"("createdById");

CREATE TABLE "CreatorApplication" (
  "id" TEXT NOT NULL,
  "opportunityId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "proposal" TEXT NOT NULL,
  "status" "CreatorApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
  "decisionNote" TEXT,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreatorApplication_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CreatorApplication_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "CreatorOpportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorApplication_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorApplication_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CreatorApplication_opportunityId_memberId_key" ON "CreatorApplication"("opportunityId", "memberId");
CREATE INDEX "CreatorApplication_opportunityId_status_submittedAt_idx" ON "CreatorApplication"("opportunityId", "status", "submittedAt");
CREATE INDEX "CreatorApplication_memberId_submittedAt_idx" ON "CreatorApplication"("memberId", "submittedAt");
CREATE INDEX "CreatorApplication_decidedById_idx" ON "CreatorApplication"("decidedById");

CREATE TABLE "CreatorAssignment" (
  "id" TEXT NOT NULL,
  "opportunityId" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "productionId" TEXT,
  "festivalId" TEXT,
  "fundAllocationId" TEXT,
  "commitmentId" TEXT,
  "scope" TEXT NOT NULL,
  "deliverables" TEXT NOT NULL,
  "agreedFee" INTEGER NOT NULL DEFAULT 0,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "status" "CreatorAssignmentStatus" NOT NULL DEFAULT 'OFFERED',
  "compensationStatus" "CreatorCompensationStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
  "deliverableUrl" TEXT,
  "reviewNote" TEXT,
  "paymentReference" TEXT,
  "paidAt" TIMESTAMP(3),
  "paidById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreatorAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CreatorAssignment_agreedFee_check" CHECK ("agreedFee" >= 0),
  CONSTRAINT "CreatorAssignment_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "CreatorOpportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CreatorApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "Production"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_festivalId_fkey" FOREIGN KEY ("festivalId") REFERENCES "Festival"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_fundAllocationId_fkey" FOREIGN KEY ("fundAllocationId") REFERENCES "UniversityFundAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_commitmentId_fkey" FOREIGN KEY ("commitmentId") REFERENCES "AllocationCommitment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CreatorAssignment_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CreatorAssignment_applicationId_key" ON "CreatorAssignment"("applicationId");
CREATE UNIQUE INDEX "CreatorAssignment_commitmentId_key" ON "CreatorAssignment"("commitmentId");
CREATE INDEX "CreatorAssignment_memberId_status_dueAt_idx" ON "CreatorAssignment"("memberId", "status", "dueAt");
CREATE INDEX "CreatorAssignment_opportunityId_status_idx" ON "CreatorAssignment"("opportunityId", "status");
CREATE INDEX "CreatorAssignment_fundAllocationId_status_compensationStatus_idx" ON "CreatorAssignment"("fundAllocationId", "status", "compensationStatus");
CREATE INDEX "CreatorAssignment_festivalId_status_idx" ON "CreatorAssignment"("festivalId", "status");
CREATE INDEX "CreatorAssignment_paidById_idx" ON "CreatorAssignment"("paidById");

ALTER TABLE "FinanceEntry"
  ADD CONSTRAINT "FinanceEntry_fundAllocationId_fkey" FOREIGN KEY ("fundAllocationId") REFERENCES "UniversityFundAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "FinanceEntry_allocationCommitmentId_fkey" FOREIGN KEY ("allocationCommitmentId") REFERENCES "AllocationCommitment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "FinanceEntry_creatorAssignmentId_fkey" FOREIGN KEY ("creatorAssignmentId") REFERENCES "CreatorAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "FinanceEntry_allocationCommitmentId_key" ON "FinanceEntry"("allocationCommitmentId");
CREATE UNIQUE INDEX "FinanceEntry_creatorAssignmentId_key" ON "FinanceEntry"("creatorAssignmentId");
CREATE INDEX "FinanceEntry_fundAllocationId_type_occurredAt_idx" ON "FinanceEntry"("fundAllocationId", "type", "occurredAt");
