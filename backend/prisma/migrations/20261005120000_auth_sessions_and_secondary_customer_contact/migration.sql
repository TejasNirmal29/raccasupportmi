CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "technicianId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "auth_sessions_actor_check"
      CHECK (("userId" IS NOT NULL) <> ("technicianId" IS NOT NULL)),
    CONSTRAINT "auth_sessions_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "auth_sessions_technicianId_fkey"
      FOREIGN KEY ("technicianId") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "auth_sessions_userId_expiresAt_idx"
  ON "auth_sessions"("userId", "expiresAt");
CREATE INDEX "auth_sessions_technicianId_expiresAt_idx"
  ON "auth_sessions"("technicianId", "expiresAt");
CREATE INDEX "auth_sessions_expiresAt_idx"
  ON "auth_sessions"("expiresAt");

ALTER TABLE "customers" ADD COLUMN "secondaryPocName" TEXT;
