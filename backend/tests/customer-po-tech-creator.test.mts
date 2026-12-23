import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import { ActorType, CustomerPoStatus } from "@prisma/client.ts";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let customerPoService: typeof import("../src/modules/customer-pos/service.mts")["default"];
let prisma: typeof import("../src/lib/prisma.mts")["prisma"];
let AuditService: typeof import("../src/utils/audit.service.mts")["default"];

before(async () => {
  ({ default: customerPoService } = await import(
    "../src/modules/customer-pos/service.mts"
  ));
  ({ prisma } = await import("../src/lib/prisma.mts"));
  ({ default: AuditService } = await import("../src/utils/audit.service.mts"));
});

describe("Customer PO dual-creator & audit actor FK", () => {
  it("writes createdByTechId and TECHNICIAN audit FK when created by a technician", async () => {
    const svc = customerPoService;
    let capturedCreateData: Record<string, unknown> | undefined;
    let capturedAuditPayload: Record<string, unknown> | undefined;

    const origBranchFind = prisma.branch.findFirst;
    const origCustomerFind = prisma.customer.findFirst;
    const origTechBranchFindMany = prisma.technicianBranch.findMany;
    const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;
    const origPoCreate = prisma.customerPurchaseOrder.create;
    const origTransaction = prisma.$transaction;
    const origAuditLog = AuditService.log;

    (prisma.$transaction as unknown) = async (
      fn: (tx: typeof prisma) => Promise<unknown>,
    ) => fn(prisma);
    (prisma.branch.findFirst as unknown) = async () => ({
      id: "branch-1",
      name: "Main",
      code: "MAIN",
    });
    (prisma.customer.findFirst as unknown) = async () => ({
      id: "cust-1",
      homeBranchId: "branch-1",
      companyName: "Acme Corp",
    });
    (prisma.customerPurchaseOrder.findFirst as unknown) = async () => null;
    (prisma.technicianBranch.findMany as unknown) = async () => [
      { branchId: "branch-1" },
    ];
    (prisma.customerPurchaseOrder.findFirst as unknown) = async () => null;
    (prisma.customerPurchaseOrder.create as unknown) = async (args: {
      data: Record<string, unknown>;
    }) => {
      capturedCreateData = args.data;
      return {
        id: "po-1",
        poNumber: "PO-TECH-001",
        customerId: "cust-1",
        branchId: "branch-1",
        quotationId: null,
        receivedDate: new Date("2026-12-16"),
        status: CustomerPoStatus.RECEIVED,
        filePath: null,
        fileName: null,
        notes: null,
        createdByUserId: args.data.createdByUserId ?? null,
        createdByTechId: args.data.createdByTechId ?? null,
        isDeleted: false,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    };
    (AuditService.log as unknown) = async (
      payload: Record<string, unknown>,
    ) => {
      capturedAuditPayload = payload;
    };

    try {
      const result = await svc.create(
        {
          poNumber: "PO-TECH-001",
          customerId: "cust-1",
          branchId: "branch-1",
          receivedDate: new Date("2026-12-16"),
        },
        {
          id: "tech-42",
          role: "TECHNICIAN",
          name: "Tech User",
        },
      );

      assert.equal(capturedCreateData?.createdByTechId, "tech-42");
      assert.equal(capturedCreateData?.createdByUserId, null);
      assert.equal(result.createdByTechId, "tech-42");
      assert.equal(result.createdByUserId, null);

      assert.equal(capturedAuditPayload?.actorType, ActorType.TECHNICIAN);
      assert.equal(capturedAuditPayload?.performedByTechId, "tech-42");
      assert.equal(capturedAuditPayload?.performedByUserId, undefined);
    } finally {
      prisma.branch.findFirst = origBranchFind;
      prisma.customer.findFirst = origCustomerFind;
      prisma.technicianBranch.findMany = origTechBranchFindMany;
      prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
      prisma.customerPurchaseOrder.create = origPoCreate;
      prisma.$transaction = origTransaction;
      AuditService.log = origAuditLog;
    }
  });

  it("writes createdByUserId and USER audit FK when created by a user", async () => {
    const svc = customerPoService;
    let capturedCreateData: Record<string, unknown> | undefined;
    let capturedAuditPayload: Record<string, unknown> | undefined;

    const origBranchFind = prisma.branch.findFirst;
    const origCustomerFind = prisma.customer.findFirst;
    const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;
    const origPoCreate = prisma.customerPurchaseOrder.create;
    const origTransaction = prisma.$transaction;
    const origAuditLog = AuditService.log;

    (prisma.$transaction as unknown) = async (
      fn: (tx: typeof prisma) => Promise<unknown>,
    ) => fn(prisma);
    (prisma.branch.findFirst as unknown) = async () => ({
      id: "branch-1",
      name: "Main",
      code: "MAIN",
    });
    (prisma.customer.findFirst as unknown) = async () => ({
      id: "cust-1",
      homeBranchId: "branch-1",
      companyName: "Acme Corp",
    });
    (prisma.customerPurchaseOrder.findFirst as unknown) = async () => null;
    (prisma.customerPurchaseOrder.create as unknown) = async (args: {
      data: Record<string, unknown>;
    }) => {
      capturedCreateData = args.data;
      return {
        id: "po-2",
        poNumber: "PO-USER-001",
        customerId: "cust-1",
        branchId: "branch-1",
        quotationId: null,
        receivedDate: new Date("2026-12-16"),
        status: CustomerPoStatus.RECEIVED,
        filePath: null,
        fileName: null,
        notes: null,
        createdByUserId: args.data.createdByUserId ?? null,
        createdByTechId: args.data.createdByTechId ?? null,
        isDeleted: false,
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    };
    (AuditService.log as unknown) = async (
      payload: Record<string, unknown>,
    ) => {
      capturedAuditPayload = payload;
    };

    try {
      const result = await svc.create(
        {
          poNumber: "PO-USER-001",
          customerId: "cust-1",
          branchId: "branch-1",
          receivedDate: new Date("2026-12-16"),
        },
        {
          id: "user-7",
          role: "SUPER_ADMIN",
          name: "Admin User",
          isSystemAdmin: true,
        },
      );

      assert.equal(capturedCreateData?.createdByUserId, "user-7");
      assert.equal(capturedCreateData?.createdByTechId, null);
      assert.equal(result.createdByUserId, "user-7");
      assert.equal(result.createdByTechId, null);

      assert.equal(capturedAuditPayload?.actorType, ActorType.USER);
      assert.equal(capturedAuditPayload?.performedByUserId, "user-7");
      assert.equal(capturedAuditPayload?.performedByTechId, undefined);
    } finally {
      prisma.branch.findFirst = origBranchFind;
      prisma.customer.findFirst = origCustomerFind;
      prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
      prisma.customerPurchaseOrder.create = origPoCreate;
      prisma.$transaction = origTransaction;
      AuditService.log = origAuditLog;
    }
  });

  it("schema and migration define nullable createdByTechId, relation, and index", () => {
    const schemaPath = path.resolve("prisma/schema.prisma");
    const schema = fs.readFileSync(schemaPath, "utf8");
    assert.match(schema, /createdByTechId\s+String\?/);
    assert.match(
      schema,
      /createdByTech\s+Technician\?\s+@relation\("CustomerPoCreatedByTech",\s*fields:\s*\[createdByTechId\],\s*references:\s*\[id\],\s*onDelete:\s*SetNull\)/,
    );
    assert.match(
      schema,
      /createdCustomerPos\s+CustomerPurchaseOrder\[\]\s+@relation\("CustomerPoCreatedByTech"\)/,
    );
    assert.match(schema, /@@index\(\[createdByTechId\]\)/);

    const migrationPath = path.resolve(
      "prisma/migrations/20261216140000_customer_po_created_by_tech/migration.sql",
    );
    const migration = fs.readFileSync(migrationPath, "utf8");
    assert.match(
      migration,
      /ALTER TABLE "customer_purchase_orders" ADD COLUMN\s+"createdByTechId" TEXT;/,
    );
    assert.match(
      migration,
      /CREATE INDEX "customer_purchase_orders_createdByTechId_idx" ON "customer_purchase_orders"\("createdByTechId"\);/,
    );
    assert.match(
      migration,
      /ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_createdByTechId_fkey" FOREIGN KEY \("createdByTechId"\) REFERENCES "technicians"\("id"\) ON DELETE SET NULL ON UPDATE CASCADE;/,
    );
  });
});
