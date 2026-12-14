BEGIN;
ALTER TABLE "Finding" ADD COLUMN "pluginId" TEXT;
-- Only infer a key for an unambiguous, previously imported finding.
WITH candidates AS (
  SELECT f.id, f."projectId", substring(tag FROM 8) AS plugin,
    count(*) OVER (PARTITION BY f."projectId", tag) AS matches,
    count(*) OVER (PARTITION BY f.id) AS keys
  FROM "Finding" f CROSS JOIN LATERAL unnest(f.tags) AS tag
  WHERE tag ~ '^plugin:[0-9]+$' AND 'nessus' = ANY(f.tags)
    AND EXISTS (SELECT FROM "FindingOccurrence" o WHERE o."findingId"=f.id AND o."lastImported" IS NOT NULL)
)
UPDATE "Finding" f SET "pluginId"=c.plugin FROM candidates c
WHERE c.id=f.id AND c.matches=1 AND c.keys=1;
CREATE UNIQUE INDEX "Finding_projectId_pluginId_key" ON "Finding"("projectId","pluginId");

CREATE TABLE "NessusMetadata" (
  id TEXT PRIMARY KEY,
  "findingId" TEXT NOT NULL REFERENCES "Finding"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  title TEXT NOT NULL, family TEXT, severity TEXT NOT NULL,
  synopsis TEXT, description TEXT, solution TEXT,
  cves TEXT[] NOT NULL, bids TEXT[] NOT NULL, xrefs TEXT[] NOT NULL, "seeAlso" TEXT[] NOT NULL,
  "cvssFields" JSONB NOT NULL
);
CREATE INDEX "NessusMetadata_findingId_idx" ON "NessusMetadata"("findingId");

CREATE TABLE "ReportResult" (
  id TEXT PRIMARY KEY,
  "findingId" TEXT NOT NULL, "hostId" TEXT NOT NULL,
  "metadataId" TEXT REFERENCES "NessusMetadata"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  batch TEXT NOT NULL, position INTEGER NOT NULL,
  port INTEGER, protocol TEXT, "serviceName" TEXT, "hostStart" TEXT, "hostEnd" TEXT, output TEXT,
  FOREIGN KEY ("findingId","hostId") REFERENCES "FindingOccurrence"("findingId","hostId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ReportResult_findingId_hostId_position_idx" ON "ReportResult"("findingId","hostId",position);
CREATE INDEX "ReportResult_metadataId_idx" ON "ReportResult"("metadataId");
-- Keep existing combined text intact. It cannot be reliably split back into services.
INSERT INTO "ReportResult" (id,"findingId","hostId",batch,position,output)
  SELECT gen_random_uuid()::text,"findingId","hostId",'legacy',0,"reportOutput"
  FROM "FindingOccurrence" WHERE "reportOutput" IS NOT NULL;
ALTER TABLE "FindingOccurrence" DROP COLUMN "reportOutput";
COMMIT;
