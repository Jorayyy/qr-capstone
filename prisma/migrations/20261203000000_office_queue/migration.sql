-- AlterTable
ALTER TABLE "visit_stops" ADD COLUMN "queueNumber" INTEGER,
ADD COLUMN "queueDay" DATE,
ADD COLUMN "queuedAt" TIMESTAMP(3),
ADD COLUMN "calledAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "visit_stops_departmentId_queueDay_idx" ON "visit_stops"("departmentId", "queueDay");

-- CreateIndex
CREATE UNIQUE INDEX "visit_stops_departmentId_queueDay_queueNumber_key" ON "visit_stops"("departmentId", "queueDay", "queueNumber");
