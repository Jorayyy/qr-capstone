-- CreateEnum
CREATE TYPE "ClosureType" AS ENUM ('CLOSED', 'ON_LEAVE');

-- AlterTable
ALTER TABLE "departments" ADD COLUMN "closedWeekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- CreateTable
CREATE TABLE "department_closures" (
    "id" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "type" "ClosureType" NOT NULL DEFAULT 'CLOSED',
    "allDay" BOOLEAN NOT NULL DEFAULT true,
    "startMinute" INTEGER,
    "endMinute" INTEGER,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "department_closures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "department_closures_departmentId_startDate_idx" ON "department_closures"("departmentId", "startDate");

-- AddForeignKey
ALTER TABLE "department_closures" ADD CONSTRAINT "department_closures_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
