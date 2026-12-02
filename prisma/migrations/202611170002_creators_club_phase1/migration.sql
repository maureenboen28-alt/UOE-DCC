CREATE TYPE "ClubRole" AS ENUM ('CHAIRPERSON', 'TREASURER', 'TEAM_LEAD', 'CREATOR', 'VIEWER_AUDITOR');
CREATE TYPE "ClubCreatorStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');
CREATE TYPE "ClubJobStatus" AS ENUM ('OPEN', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'CANCELLED');
CREATE TYPE "ClubAssignmentStatus" AS ENUM ('ASSIGNED', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'CANCELLED');
CREATE TYPE "ClubDeliverableReviewStatus" AS ENUM ('PENDING', 'REVISION_REQUESTED', 'APPROVED');
CREATE TYPE "ClubPaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'DISPUTED');

CREATE TABLE "ClubRoleAssignment" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "ClubRole" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubRoleAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubRoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubRoleAssignment_userId_role_key" ON "ClubRoleAssignment"("userId", "role");
CREATE INDEX "ClubRoleAssignment_role_userId_idx" ON "ClubRoleAssignment"("role", "userId");

CREATE TABLE "ClubCreator" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "equipmentOwned" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "ClubCreatorStatus" NOT NULL DEFAULT 'ACTIVE',
  "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "publicProfile" BOOLEAN NOT NULL DEFAULT false,
  "bio" TEXT,
  "portfolioUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubCreator_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubCreator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubCreator_userId_key" ON "ClubCreator"("userId");
CREATE INDEX "ClubCreator_status_ratingAvg_idx" ON "ClubCreator"("status", "ratingAvg");
CREATE INDEX "ClubCreator_phone_idx" ON "ClubCreator"("phone");

CREATE TABLE "ClubJobRole" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "defaultRate" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubJobRole_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubJobRole_defaultRate_check" CHECK ("defaultRate" >= 0)
);
CREATE UNIQUE INDEX "ClubJobRole_name_key" ON "ClubJobRole"("name");
CREATE INDEX "ClubJobRole_name_idx" ON "ClubJobRole"("name");

CREATE TABLE "ClubCreatorRole" (
  "id" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubCreatorRole_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubCreatorRole_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "ClubCreator"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClubCreatorRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "ClubJobRole"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubCreatorRole_creatorId_roleId_key" ON "ClubCreatorRole"("creatorId", "roleId");
CREATE INDEX "ClubCreatorRole_roleId_creatorId_idx" ON "ClubCreatorRole"("roleId", "creatorId");

CREATE TABLE "ClubJob" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "requester" TEXT NOT NULL,
  "venue" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "deadline" TIMESTAMP(3) NOT NULL,
  "budget" INTEGER NOT NULL,
  "status" "ClubJobStatus" NOT NULL DEFAULT 'OPEN',
  "isClientRequest" BOOLEAN NOT NULL DEFAULT false,
  "sourceJobId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubJob_budget_check" CHECK ("budget" >= 0),
  CONSTRAINT "ClubJob_sourceJobId_fkey" FOREIGN KEY ("sourceJobId") REFERENCES "ClubJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubJob_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ClubJob_status_startsAt_deadline_idx" ON "ClubJob"("status", "startsAt", "deadline");
CREATE INDEX "ClubJob_type_status_idx" ON "ClubJob"("type", "status");
CREATE INDEX "ClubJob_createdById_createdAt_idx" ON "ClubJob"("createdById", "createdAt");
CREATE INDEX "ClubJob_sourceJobId_idx" ON "ClubJob"("sourceJobId");

CREATE TABLE "ClubJobAssignment" (
  "id" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "backupCreatorId" TEXT,
  "agreedAmount" INTEGER NOT NULL,
  "status" "ClubAssignmentStatus" NOT NULL DEFAULT 'ASSIGNED',
  "termsAcceptedAt" TIMESTAMP(3),
  "checkedInAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubJobAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubJobAssignment_agreedAmount_check" CHECK ("agreedAmount" >= 0),
  CONSTRAINT "ClubJobAssignment_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ClubJob"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClubJobAssignment_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "ClubCreator"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubJobAssignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "ClubJobRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubJobAssignment_jobId_creatorId_roleId_key" ON "ClubJobAssignment"("jobId", "creatorId", "roleId");
CREATE INDEX "ClubJobAssignment_creatorId_status_submittedAt_idx" ON "ClubJobAssignment"("creatorId", "status", "submittedAt");
CREATE INDEX "ClubJobAssignment_roleId_status_idx" ON "ClubJobAssignment"("roleId", "status");
CREATE INDEX "ClubJobAssignment_jobId_status_idx" ON "ClubJobAssignment"("jobId", "status");
CREATE INDEX "ClubJobAssignment_backupCreatorId_idx" ON "ClubJobAssignment"("backupCreatorId");

CREATE TABLE "ClubDeliverable" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "link" TEXT NOT NULL,
  "notes" TEXT,
  "reviewStatus" "ClubDeliverableReviewStatus" NOT NULL DEFAULT 'PENDING',
  "reviewerId" TEXT,
  "qualityScore" INTEGER,
  "timelinessScore" INTEGER,
  "professionalismScore" INTEGER,
  "reviewComment" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubDeliverable_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubDeliverable_scores_check" CHECK (
    ("qualityScore" IS NULL OR ("qualityScore" BETWEEN 1 AND 5))
    AND ("timelinessScore" IS NULL OR ("timelinessScore" BETWEEN 1 AND 5))
    AND ("professionalismScore" IS NULL OR ("professionalismScore" BETWEEN 1 AND 5))
  ),
  CONSTRAINT "ClubDeliverable_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ClubJobAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ClubDeliverable_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ClubDeliverable_assignmentId_reviewStatus_submittedAt_idx" ON "ClubDeliverable"("assignmentId", "reviewStatus", "submittedAt");
CREATE INDEX "ClubDeliverable_reviewerId_reviewedAt_idx" ON "ClubDeliverable"("reviewerId", "reviewedAt");
CREATE INDEX "ClubDeliverable_reviewStatus_submittedAt_idx" ON "ClubDeliverable"("reviewStatus", "submittedAt");

CREATE TABLE "ClubPayment" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'CASH',
  "mpesaReceipt" TEXT,
  "phone" TEXT,
  "status" "ClubPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "reference" TEXT,
  "disputeNote" TEXT,
  "initiatedById" TEXT NOT NULL,
  "approvedById" TEXT,
  "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "rawCallback" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClubPayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubPayment_amount_check" CHECK ("amount" >= 0),
  CONSTRAINT "ClubPayment_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ClubJobAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubPayment_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "ClubCreator"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubPayment_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ClubPayment_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClubPayment_mpesaReceipt_key" ON "ClubPayment"("mpesaReceipt");
CREATE INDEX "ClubPayment_status_initiatedAt_idx" ON "ClubPayment"("status", "initiatedAt");
CREATE INDEX "ClubPayment_creatorId_status_paidAt_idx" ON "ClubPayment"("creatorId", "status", "paidAt");
CREATE INDEX "ClubPayment_assignmentId_status_idx" ON "ClubPayment"("assignmentId", "status");
CREATE INDEX "ClubPayment_initiatedById_idx" ON "ClubPayment"("initiatedById");
CREATE INDEX "ClubPayment_approvedById_idx" ON "ClubPayment"("approvedById");

CREATE TABLE "ClubAuditLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "ip" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubAuditLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ClubAuditLog_actorId_createdAt_idx" ON "ClubAuditLog"("actorId", "createdAt");
CREATE INDEX "ClubAuditLog_entity_entityId_createdAt_idx" ON "ClubAuditLog"("entity", "entityId", "createdAt");
CREATE INDEX "ClubAuditLog_action_createdAt_idx" ON "ClubAuditLog"("action", "createdAt");
CREATE INDEX "ClubAuditLog_createdAt_idx" ON "ClubAuditLog"("createdAt");

INSERT INTO "ClubJobRole" ("id", "name", "defaultRate", "updatedAt")
VALUES
  ('club-role-videographer', 'Videographer', 0, CURRENT_TIMESTAMP),
  ('club-role-photographer', 'Photographer', 0, CURRENT_TIMESTAMP),
  ('club-role-editor', 'Editor', 0, CURRENT_TIMESTAMP),
  ('club-role-drone-operator', 'Drone operator', 0, CURRENT_TIMESTAMP),
  ('club-role-mc', 'MC', 0, CURRENT_TIMESTAMP),
  ('club-role-designer', 'Designer', 0, CURRENT_TIMESTAMP),
  ('club-role-social-media', 'Social media', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
