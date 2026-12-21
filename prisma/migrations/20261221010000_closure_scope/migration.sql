CREATE TYPE "ClosureScope" AS ENUM ('HEAD', 'OFFICE');

ALTER TABLE "department_closures" ADD COLUMN "scope" "ClosureScope" NOT NULL DEFAULT 'OFFICE';

UPDATE "department_closures" SET "scope" = 'HEAD' WHERE "type" <> 'CLOSED';
