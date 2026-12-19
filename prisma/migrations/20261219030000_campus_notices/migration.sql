-- CreateTable
CREATE TABLE "campus_notices" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "campus_notices_pkey" PRIMARY KEY ("id")
);

-- Seed the notices previously hardcoded on the homepage, preserving order
INSERT INTO "campus_notices" ("id", "text", "createdAt", "updatedAt") VALUES
    (gen_random_uuid()::text, 'Visitor registration is open — pre-register for your QR pass', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Bring the same valid ID you used at registration', CURRENT_TIMESTAMP + INTERVAL '1 millisecond', CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Check posted closed offices before heading to a department', CURRENT_TIMESTAMP + INTERVAL '2 milliseconds', CURRENT_TIMESTAMP);
