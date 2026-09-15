-- Public, shareable customer status-link slug (random + unguessable).
-- Anyone with the link can view this customer's open ticket status only.
-- Regenerate the slug to revoke a previously shared link.
-- Backfill existing rows so every customer immediately gets a shareable link.
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "publicSlug" TEXT;

-- Uniqueness + exact-match lookup by slug.
CREATE UNIQUE INDEX IF NOT EXISTS "customers_publicSlug_key" ON "customers" ("publicSlug");

-- Backfill with a cryptographically secure 128-bit token. Hex is unambiguous
-- when a user reads/copies the link aloud; pgcrypto is available on PostgreSQL.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

UPDATE "customers"
   SET "publicSlug" = encode(gen_random_bytes(16), 'hex')
 WHERE "publicSlug" IS NULL;
