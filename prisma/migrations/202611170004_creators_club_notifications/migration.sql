CREATE TYPE "ClubNotificationStatus" AS ENUM ('UNREAD', 'READ');

CREATE TABLE "ClubNotification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "ClubNotificationStatus" NOT NULL DEFAULT 'UNREAD',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3),
  CONSTRAINT "ClubNotification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClubNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ClubNotification_userId_status_createdAt_idx"
ON "ClubNotification"("userId", "status", "createdAt");