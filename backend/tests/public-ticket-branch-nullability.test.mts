import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function readBackendFile(...segments: string[]): string {
  return readFileSync(path.join(backendRoot, ...segments), "utf8");
}

function ticketModelBlock(schema: string): string {
  const match = schema.match(/model Ticket \{[\s\S]*?\n\}/);
  assert.ok(match, "Ticket model should exist in Prisma schema");
  return match[0];
}

describe("public ticket branch nullability", () => {
  it("keeps Ticket.branchId nullable for unassigned customer portal tickets", () => {
    const schema = readBackendFile("prisma", "schema.prisma");
    const ticketModel = ticketModelBlock(schema);

    assert.match(ticketModel, /\bbranchId\s+String\?/);
    assert.match(ticketModel, /\bbranch\s+Branch\?/);
  });

  it("keeps the nullable-branch migration checked in", () => {
    const migration = readBackendFile(
      "prisma",
      "migrations",
      "20260915100000_allow_unassigned_public_tickets",
      "migration.sql",
    );

    assert.match(migration, /ALTER TABLE "tickets" ALTER COLUMN "branchId" DROP NOT NULL/);
  });

  it("accepts legacy public catalog IDs and persists the selected active branch", () => {
    const dto = readBackendFile("src", "modules", "tickets", "dto.mts");
    const service = readBackendFile("src", "modules", "tickets", "service.mts");

    assert.match(dto, /const publicCatalogIdField[\s\S]*\.max\(191/);
    assert.match(dto, /export const PublicCreateTicketDto[\s\S]*branchId: publicCatalogIdField\("branchId"\)/);
    assert.match(dto, /productCategoryId: publicCatalogIdField\("productCategoryId"\)/);
    assert.match(service, /where: \{ id: dto\.branchId, isActive: true \}/);
    assert.match(service, /branchId: branch\.id/);
  });

  it("limits branchless-ticket triage to administrators with global branch access", () => {
    const service = readBackendFile("src", "modules", "tickets", "service.mts");

    assert.match(service, /actor\.role === "SUPER_ADMIN" && \(await canViewAllBranches\(actor\)\)/);
  });

  it("redacts both customer and public-ticket capability slugs from request logs", () => {
    const app = readBackendFile("src", "app.mts");

    assert.match(app, /\/customers\\\/public\\\/\)\[\^\/\]\+\(\\\/status\)/);
    assert.match(app, /\/tickets\\\/public\\\/\)\[\^\/\]\+\(\\\/tickets\)/);
  });

  it("does not recursively scan the upload volume for requested files", () => {
    const uploadsRouter = readBackendFile("src", "modules", "uploads", "router.mts");

    assert.doesNotMatch(uploadsRouter, /findFileByNameRecursive|readdirSync/);
    assert.match(uploadsRouter, /fs\.statSync\(filePath\)\.isFile\(\)/);
  });
});
