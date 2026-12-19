-- CreateTable
CREATE TABLE "department_photos" (
    "id" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "department_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "department_photos_departmentId_idx" ON "department_photos"("departmentId");

-- AddForeignKey
ALTER TABLE "department_photos" ADD CONSTRAINT "department_photos_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill legacy single photo as the cover photo
INSERT INTO "department_photos" ("id", "departmentId", "path", "position")
SELECT gen_random_uuid()::text, "id", "photoPath", 0
FROM "departments"
WHERE "photoPath" IS NOT NULL AND "photoPath" <> '';
