-- CreateTable
CREATE TABLE "buildings" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "buildings_name_key" ON "buildings"("name");

-- CreateTable
CREATE TABLE "department_buildings" (
    "departmentId" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,
    CONSTRAINT "department_buildings_pkey" PRIMARY KEY ("departmentId","buildingId")
);

-- CreateIndex
CREATE INDEX "department_buildings_buildingId_idx" ON "department_buildings"("buildingId");

-- AddForeignKey
ALTER TABLE "department_buildings" ADD CONSTRAINT "department_buildings_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_buildings" ADD CONSTRAINT "department_buildings_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "buildings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill legacy free-text building names into buildings + links
INSERT INTO "buildings" ("id", "name", "updatedAt")
SELECT gen_random_uuid()::text, legacy."name", CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT btrim("building") AS "name"
    FROM "departments"
    WHERE "building" IS NOT NULL AND btrim("building") <> ''
) AS legacy;

INSERT INTO "department_buildings" ("departmentId", "buildingId")
SELECT d."id", b."id"
FROM "departments" d
JOIN "buildings" b ON b."name" = btrim(d."building")
WHERE d."building" IS NOT NULL AND btrim(d."building") <> '';

-- AlterTable
ALTER TABLE "departments" DROP COLUMN "building";
