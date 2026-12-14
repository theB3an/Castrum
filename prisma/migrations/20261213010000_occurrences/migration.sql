BEGIN;
ALTER TABLE "FindingHost" RENAME TO "FindingOccurrence";
ALTER TABLE "FindingOccurrence" RENAME CONSTRAINT "FindingHost_pkey" TO "FindingOccurrence_pkey";
ALTER TABLE "FindingOccurrence" RENAME CONSTRAINT "FindingHost_findingId_fkey" TO "FindingOccurrence_findingId_fkey";
ALTER TABLE "FindingOccurrence" RENAME CONSTRAINT "FindingHost_hostId_fkey" TO "FindingOccurrence_hostId_fkey";
ALTER TABLE "FindingOccurrence"
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "lastImported" TIMESTAMP(3),
  ADD COLUMN "statusChangedAt" TIMESTAMP(3),
  ADD COLUMN "reportOutput" TEXT;
CREATE INDEX "FindingOccurrence_hostId_idx" ON "FindingOccurrence"("hostId");
CREATE INDEX "FindingOccurrence_findingId_status_idx" ON "FindingOccurrence"("findingId", "status");
UPDATE "FindingOccurrence" o SET "status" = f."status", "firstSeen" = f."createdAt"
  FROM "Finding" f WHERE f.id = o."findingId";
ALTER TABLE "Finding" DROP COLUMN "status";

ALTER TABLE "FindingService" DROP CONSTRAINT "FindingService_findingId_fkey";
ALTER TABLE "FindingService" ADD COLUMN "hostId" TEXT;
UPDATE "FindingService" fs SET "hostId" = s."hostId" FROM "Service" s WHERE fs."serviceId" = s.id;
ALTER TABLE "FindingService" ALTER COLUMN "hostId" SET NOT NULL;
INSERT INTO "FindingOccurrence" ("findingId", "hostId")
  SELECT "findingId", "hostId" FROM "FindingService" ON CONFLICT DO NOTHING;
ALTER TABLE "FindingService" ADD CONSTRAINT "FindingService_findingId_hostId_fkey"
  FOREIGN KEY ("findingId","hostId") REFERENCES "FindingOccurrence"("findingId","hostId")
  ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;
