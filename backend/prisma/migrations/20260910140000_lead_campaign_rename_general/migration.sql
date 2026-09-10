-- Rename seeded campaign away from "General / Ripl" branding
UPDATE "lead_campaigns"
SET
  "name" = 'General',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'ripl'
  AND "name" = 'General / Ripl';
