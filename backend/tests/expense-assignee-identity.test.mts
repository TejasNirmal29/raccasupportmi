import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  excludeTechniciansWithAdminIdentity,
  normalizeIdentityEmail,
} from "../src/modules/expense/assignee-identity.mts";

const backendRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

describe("expense assignee identity", () => {
  it("normalizes corporate email identity", () => {
    assert.equal(
      normalizeIdentityEmail("  Mahesh@RaccaInfotech.com "),
      "mahesh@raccainfotech.com",
    );
    assert.equal(normalizeIdentityEmail("  "), null);
  });

  it("prefers an admin login when the technician login has the same email", () => {
    const result = excludeTechniciansWithAdminIdentity(
      [{ email: "mahesh@raccainfotech.com" }],
      [
        { id: "duplicate", email: "MAHESH@RACCAINFOTECH.COM" },
        { id: "technician-only", email: "tech@raccainfotech.com" },
        { id: "no-email", email: null },
      ],
    );

    assert.deepEqual(
      result.map((row) => row.id),
      ["technician-only", "no-email"],
    );
  });

  it("ships a migration for already-pending duplicate identities", () => {
    const migration = readFileSync(
      path.join(
        backendRoot,
        "prisma",
        "migrations",
        "20260917173000_canonicalize_pending_expense_assignees",
        "migration.sql",
      ),
      "utf8",
    );

    assert.match(migration, /LOWER\(TRIM\(admin_user\."email"\)\)/);
    assert.match(migration, /"assigneeUserId" = admin_user\."id"/);
    assert.match(migration, /"assigneeTechId" = NULL/);
    assert.match(migration, /'PENDING_ASSIGNEE'/);
    assert.match(migration, /admin_user\."role" = 'SUPER_ADMIN'/);
  });
});
