import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const {
  CreateCustomerPoDto,
  UpdateCustomerPoDto,
  DcPrefillQueryDto,
} = await import("../src/modules/customer-pos/dto.mts");
const {
  mapCustomerPoToDcPrefill,
  applyCustomerPoLineUpdatesInTx,
  isUniquePoNumberError,
  default: customerPoService,
} = await import("../src/modules/customer-pos/service.mts");
const { prisma } = await import("../src/lib/prisma.mts");
const {
  validateCustomerPoFulfillment,
} = await import("../src/modules/delivery-challans/service.mts");

test("CreateCustomerPoDto and UpdateCustomerPoDto trim poNumber while preserving case", () => {
  const created = CreateCustomerPoDto.parse({
    poNumber: "  Po-2026-AbC  ",
    customerId: "c123456789012345678901234",
    receivedDate: "2026-12-16",
  });
  assert.equal(created.poNumber, "Po-2026-AbC");

  const updated = UpdateCustomerPoDto.parse({
    poNumber: "\tPO-2026-XyZ\n",
  });
  assert.equal(updated.poNumber, "PO-2026-XyZ");
});

test("DcPrefillQueryDto validates optional excludeDcId CUID", () => {
  assert.deepEqual(DcPrefillQueryDto.parse({}), {});
  const valid = DcPrefillQueryDto.parse({
    excludeDcId: "c123456789012345678901234",
  });
  assert.equal(valid.excludeDcId, "c123456789012345678901234");
  assert.throws(() => DcPrefillQueryDto.parse({ excludeDcId: "bad-id" }));
});

test("mapCustomerPoToDcPrefill separates dispatchedQty and draftReservedQty from remainingQty", () => {
  const prefill = mapCustomerPoToDcPrefill({
    id: "po-1",
    poNumber: "PO-2026-001",
    receivedDate: new Date("2026-12-16"),
    branchId: "branch-1",
    customerId: "cust-1",
    quotationId: null,
    customer: {
      companyName: "Acme Corp",
      address: null,
      city: null,
      pocName: null,
      pocPhone: null,
      gstNumber: null,
    },
    quotation: null,
    lines: [
      {
        id: "pol-1",
        productId: "prod-1",
        description: "Scanner",
        sku: "SCN-1",
        hsnSac: "8471",
        uom: "Nos",
        orderedQty: 10,
        dispatchedQty: 4,
        draftReservedQty: 3,
        product: {
          name: "Scanner",
          sku: "SCN-1",
          requireSerialNumbers: true,
        },
      },
    ],
  });

  assert.equal(prefill.lines[0]?.orderedQty, 10);
  assert.equal(prefill.lines[0]?.dispatchedQty, 4);
  assert.equal(prefill.lines[0]?.draftReservedQty, 3);
  assert.equal(prefill.lines[0]?.remainingQty, 3);
  assert.equal(prefill.lines[0]?.quantity, 3);
});

test("validateCustomerPoFulfillment aggregates DRAFT and DISPATCHED quantities and excludes excludeDcId", async () => {
  let capturedStatusFilter: unknown = null;
  let capturedExcludeFilter: unknown = null;

  const mockDb = {
    customerPurchaseOrder: {
      findFirst: async () => ({
        id: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
      }),
    },
    customerPurchaseOrderLine: {
      findMany: async () => [
        {
          id: "pol-1",
          productId: "prod-1",
          orderedQty: 10,
          description: "Scanner",
        },
      ],
    },
    deliveryChallanLineItem: {
      groupBy: async (args: {
        where: { deliveryChallan: { status?: unknown; id?: unknown } };
      }) => {
        capturedStatusFilter = args.where.deliveryChallan.status;
        capturedExcludeFilter = args.where.deliveryChallan.id;
        return [{ customerPoLineId: "pol-1", _sum: { quantity: 7 } }];
      },
    },
  };

  // 7 reserved + 4 requested = 11 > 10 -> should reject
  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(mockDb as never, {
        customerPoId: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
        lines: [
          { customerPoLineId: "pol-1", productId: "prod-1", quantity: 4 },
        ],
        excludeDcId: "dc-draft-1",
      }),
    /exceeds remaining Customer PO quantity/,
  );

  assert.deepEqual(capturedStatusFilter, {
    in: ["DRAFT", "DISPATCHED"],
  });
  assert.deepEqual(capturedExcludeFilter, { not: "dc-draft-1" });

  // 7 reserved + 3 requested = 10 <= 10 -> should pass
  await validateCustomerPoFulfillment(mockDb as never, {
    customerPoId: "po-1",
    customerId: "cust-1",
    branchId: "branch-1",
    lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 3 }],
    excludeDcId: "dc-draft-1",
  });
});

test("applyCustomerPoLineUpdatesInTx rejects reducing orderedQty below combined dispatched + draft reserved total", async () => {
  const mockTx = {
    $queryRaw: async () => [
      {
        id: "pol-1",
        productId: "prod-1",
        description: "Scanner",
        orderedQty: 10,
      },
    ],
    deliveryChallanLineItem: {
      groupBy: async (args: {
        where: { deliveryChallan: { status: string } };
      }) => {
        if (args.where.deliveryChallan.status === "DISPATCHED") {
          return [{ customerPoLineId: "pol-1", _sum: { quantity: 4 } }];
        }
        return [{ customerPoLineId: "pol-1", _sum: { quantity: 3 } }];
      },
      findMany: async () => [],
    },
    customerPurchaseOrderLine: {
      deleteMany: async () => ({ count: 0 }),
      update: async () => ({}),
      create: async () => ({}),
    },
  };

  await assert.rejects(
    () =>
      applyCustomerPoLineUpdatesInTx(mockTx as never, "po-1", [
        {
          productId: "prod-1",
          description: "Scanner",
          sku: "SCN-1",
          hsnSac: null,
          uom: "Nos",
          orderedQty: 6, // 4 dispatched + 3 draft = 7 reserved
          sortOrder: 0,
        },
      ]),
    /cannot be less than already reserved Delivery Challan quantity \(7\)/,
  );
});

test("migration SQL preflights blank and duplicate active poNumbers, trims active rows, and creates partial unique index", () => {
  const sqlPath = path.resolve(
    "prisma/migrations/20261216120000_customer_po_number_unique_active/migration.sql",
  );
  const sql = fs.readFileSync(sqlPath, "utf8");

  assert.match(sql, /^\s*BEGIN;/m);
  assert.match(
    sql,
    /LOCK TABLE customer_purchase_orders IN SHARE ROW EXCLUSIVE MODE;/,
  );
  assert.match(sql, /btrim\("poNumber"\)\s*=\s*''/);
  assert.match(sql, /GROUP BY btrim\("poNumber"\)/);
  assert.match(sql, /HAVING count\(\*\) > 1/);
  assert.match(sql, /RAISE EXCEPTION/);
  assert.match(sql, /UPDATE customer_purchase_orders/);
  assert.match(
    sql,
    /CREATE UNIQUE INDEX "customer_purchase_orders_poNumber_active_key"/,
  );
  assert.match(sql, /WHERE "isDeleted" = false/);
  assert.match(sql, /COMMIT;\s*$/);

  const beginIdx = sql.search(/^\s*BEGIN;/m);
  const lockIdx = sql.indexOf(
    "LOCK TABLE customer_purchase_orders IN SHARE ROW EXCLUSIVE MODE;",
  );
  const preflightIdx = sql.indexOf("DO $$");
  const updateIdx = sql.indexOf("UPDATE customer_purchase_orders");
  const indexIdx = sql.indexOf(
    'CREATE UNIQUE INDEX "customer_purchase_orders_poNumber_active_key"',
  );
  const commitIdx = sql.lastIndexOf("COMMIT;");
  assert.ok(
    beginIdx >= 0 &&
      beginIdx < lockIdx &&
      lockIdx < preflightIdx &&
      preflightIdx < updateIdx &&
      updateIdx < indexIdx &&
      indexIdx < commitIdx,
    "expected BEGIN -> LOCK TABLE -> preflight -> UPDATE -> CREATE UNIQUE INDEX -> COMMIT ordering",
  );
});

test("isUniquePoNumberError only matches poNumber or customer_purchase_orders_poNumber_active_key", () => {
  assert.equal(
    isUniquePoNumberError({ code: "P2002", meta: { target: ["poNumber"] } }),
    true,
  );
  assert.equal(
    isUniquePoNumberError({
      code: "P2002",
      meta: { target: ["customer_purchase_orders_poNumber_active_key"] },
    }),
    true,
  );
  assert.equal(
    isUniquePoNumberError({
      code: "P2002",
      meta: { target: "customer_purchase_orders_poNumber_active_key" },
    }),
    true,
  );
  assert.equal(
    isUniquePoNumberError({ code: "P2002", meta: { target: "poNumber" } }),
    true,
  );

  assert.equal(
    isUniquePoNumberError({ code: "P2002", meta: { target: ["code"] } }),
    false,
  );
  assert.equal(
    isUniquePoNumberError({
      code: "P2002",
      meta: { target: "customer_purchase_orders_code_key" },
    }),
    false,
  );
  assert.equal(isUniquePoNumberError({ code: "P2002", meta: {} }), false);
  assert.equal(isUniquePoNumberError({ code: "P2002" }), false);
  assert.equal(
    isUniquePoNumberError({ code: "P2003", meta: { target: ["poNumber"] } }),
    false,
  );
});

test("getDeliveryChallanPrefill rejects excludeDcId with mismatched customerId or branchId", async (t) => {
  const poRow = {
    id: "po-1",
    poNumber: "PO-001",
    receivedDate: new Date("2026-01-01T00:00:00Z"),
    branchId: "branch-1",
    customerId: "cust-1",
    quotationId: null,
    customer: {
      companyName: "Acme",
      address: null,
      city: null,
      pocName: null,
      pocPhone: null,
      gstNumber: null,
    },
    quotation: null,
    lines: [],
  };
  const actor = {
    id: "user-1",
    role: "SUPER_ADMIN",
    branchId: "branch-1",
  } as any;

  const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;
  const origDcFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origUserFindUnique = prisma.user.findUnique;
  t.after(() => {
    prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
    prisma.deliveryChallan.findFirst = origDcFindFirst;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.user.findUnique = origUserFindUnique;
  });

  prisma.user.findUnique = (async () => ({
    canViewAllBranches: true,
    isSystemAdmin: true,
  })) as any;
  prisma.branch.findFirst = (async () => ({ id: "branch-1", isActive: true })) as any;
  prisma.customerPurchaseOrder.findFirst = (async () => poRow) as any;
  prisma.deliveryChallan.findFirst = (async () => ({
    id: "dc-1",
    customerId: "cust-other",
    branchId: "branch-1",
  })) as any;

  await assert.rejects(
    () => customerPoService.getDeliveryChallanPrefill("po-1", actor, "dc-1"),
    (err: any) => err?.statusCode === 400 && /Invalid excludeDcId/.test(err.message),
  );

  prisma.deliveryChallan.findFirst = (async () => ({
    id: "dc-1",
    customerId: "cust-1",
    branchId: "branch-other",
  })) as any;

  await assert.rejects(
    () => customerPoService.getDeliveryChallanPrefill("po-1", actor, "dc-1"),
    (err: any) => err?.statusCode === 400 && /Invalid excludeDcId/.test(err.message),
  );
});
