-- Add a case-insensitive key to prevent duplicate building names
ALTER TABLE "buildings" ADD COLUMN "nameKey" TEXT;

UPDATE "buildings" SET "nameKey" = lower(btrim("name"));

-- Merge case-insensitive duplicates: keep the building with the most departments,
-- then the oldest, and move department links to the survivor.
CREATE TEMP TABLE building_canonical AS
WITH ranked AS (
    SELECT b."id", b."nameKey",
           row_number() OVER (
               PARTITION BY b."nameKey"
               ORDER BY (
                   SELECT count(*) FROM "department_buildings" db WHERE db."buildingId" = b."id"
               ) DESC, b."createdAt" ASC, b."id" ASC
           ) AS rn
    FROM "buildings" b
)
SELECT r."id" AS dup_id, c."id" AS keep_id
FROM ranked r
JOIN ranked c ON c."nameKey" = r."nameKey" AND c.rn = 1
WHERE r.rn > 1;

INSERT INTO "department_buildings" ("departmentId", "buildingId")
SELECT db."departmentId", bc.keep_id
FROM "department_buildings" db
JOIN building_canonical bc ON bc.dup_id = db."buildingId"
ON CONFLICT ("departmentId", "buildingId") DO NOTHING;

DELETE FROM "buildings" WHERE "id" IN (SELECT dup_id FROM building_canonical);

DROP TABLE building_canonical;

ALTER TABLE "buildings" ALTER COLUMN "nameKey" SET NOT NULL;

CREATE UNIQUE INDEX "buildings_nameKey_key" ON "buildings"("nameKey");
