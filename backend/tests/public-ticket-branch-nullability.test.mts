import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DeliveryChallanListQueryDto, DispatchDeliveryChallanDto } from "../src/modules/delivery-challans/dto.mts";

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

function deliveryChallanModelBlock(schema: string): string {
  const match = schema.match(/model DeliveryChallan \{[\s\S]*?\n\}/);
  assert.ok(match, "DeliveryChallan model should exist in Prisma schema");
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
    assert.match(uploadsRouter, /getTimestampShard/);
    assert.match(uploadsRouter, /fs\.statSync\(candidate\)\.isFile\(\)/);
  });
});

describe("delivery challan technician ownership", () => {
  it("keeps technician creator tracking in the Prisma model", () => {
    const schema = readBackendFile("prisma", "schema.prisma");
    const dcModel = deliveryChallanModelBlock(schema);

    assert.match(dcModel, /\bcreatedByTechId\s+String\?/);
    assert.match(dcModel, /DeliveryChallanCreatedByTech/);
    assert.match(dcModel, /@@index\(\[createdByTechId\]\)/);
  });

  it("keeps the technician creator migration checked in", () => {
    const migration = readBackendFile(
      "prisma",
      "migrations",
      "20260916120000_dc_created_by_tech",
      "migration.sql",
    );

    assert.match(migration, /ADD COLUMN IF NOT EXISTS "createdByTechId" TEXT/);
    assert.match(migration, /delivery_challans_createdByTechId_fkey/);
    assert.match(migration, /delivery_challans_createdByTechId_idx/);
  });
});

describe("delivery challan dispatch safety", () => {
  it("locks the DC and atomically claims inventory serials exactly once", () => {
    const service = readBackendFile(
      "src",
      "modules",
      "delivery-challans",
      "service.mts",
    );
    const dispatchMatch = service.match(
      /async dispatch\([\s\S]*?async receivePod/,
    );
    assert.ok(dispatchMatch, "delivery challan dispatch method should exist");
    const dispatchBody = dispatchMatch[0];

    assert.match(
      service,
      /lockDeliveryChallanForMutation[\s\S]*FOR UPDATE/,
      "draft mutations must lock the delivery challan row",
    );
    assert.match(
      dispatchBody,
      /const full = await lockDeliveryChallanForMutation\(tx, id\)/,
      "dispatch must load its lines under the DC lock",
    );
    assert.match(
      dispatchBody,
      /where: \{ id, status: DeliveryChallanStatus\.DRAFT, isDeleted: false \}/,
    );
    assert.match(
      dispatchBody,
      /await assertCanUseInventorySerials\(actor\)/,
      "inventory-linked dispatch must require Inventory Create",
    );
    assert.match(
      dispatchBody,
      /branchId: full\.branchId,[\s\S]*status: "IN_STOCK"/,
      "serial claims must be branch-scoped and conditional on in-stock status",
    );
    assert.match(
      dispatchBody,
      /type: InventoryMovementType\.SUBTRACT/,
      "dispatch must record the stock subtraction",
    );
    assert.match(
      dispatchBody,
      /await tx\.auditLog\.create\(/,
      "dispatch audit entry must commit atomically with inventory and dispatch",
    );
    assert.match(
      dispatchBody,
      /new Date\(`\$\{dto\.dispatchDate\}T00:00:00\.000Z`\)/,
      "date-only dispatch values must not shift with server timezone",
    );
    assert.match(
      dispatchBody,
      /podDueDate\.setUTCDate\(podDueDate\.getUTCDate\(\) \+ 3\)/,
      "POD reminder deadline must be three calendar days after dispatch",
    );
  });
});

describe("delivery challan dispatch query contracts", () => {
  it("parses POD reminder query booleans without treating false as true", () => {
    assert.equal(
      DeliveryChallanListQueryDto.parse({ podReminder: "false" }).podReminder,
      false,
    );
    assert.equal(
      DeliveryChallanListQueryDto.parse({ podReminder: "true" }).podReminder,
      true,
    );
  });

  it("accepts valid date-only dispatch values and rejects impossible calendar dates", () => {
    const valid = DispatchDeliveryChallanDto.safeParse({
      dispatchDate: "2026-09-23",
      courierCompany: "SELF",
      selfPersonName: "Delivery owner",
    });
    const invalid = DispatchDeliveryChallanDto.safeParse({
      dispatchDate: "2026-02-30",
      courierCompany: "SELF",
      selfPersonName: "Delivery owner",
    });

    assert.equal(valid.success, true);
    assert.equal(invalid.success, false);
  });
});
