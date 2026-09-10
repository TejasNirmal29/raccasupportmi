-- Default inbound campaign so share links work immediately
INSERT INTO "lead_campaigns" ("id", "slug", "name", "isActive", "createdAt", "updatedAt")
VALUES (
  'leadcamp_default_ripl',
  'ripl',
  'General / Ripl',
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("slug") DO NOTHING;
