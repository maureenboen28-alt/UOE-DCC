ALTER TABLE "ClubBudget" ADD COLUMN "reserved" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClubBudget" ADD CONSTRAINT "ClubBudget_reserved_check" CHECK ("reserved" >= 0 AND "reserved" <= "allocated");
