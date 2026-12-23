import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DcSelectableQueryDto } from "../src/modules/customer-pos/dto.mts";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/test";
const { buildDcSelectableCustomerPos, classifyPoFulfillmentStatus } =
  await import("../src/modules/customer-pos/service.mts");

test("classifyPoFulfillmentStatus classifies Not dispatched, Partial, and Fully dispatched", () => {
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 10, dispatchedQty: 0, remainingQty: 10 }),
    "Not dispatched",
  );
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 10, dispatchedQty: 0, remainingQty: 4 }),
    "Not dispatched",
  );
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 10, dispatchedQty: 4, remainingQty: 6 }),
    "Partial",
  );
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 10, dispatchedQty: 10, remainingQty: 0 }),
    "Fully dispatched",
  );
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 10, dispatchedQty: 6, remainingQty: 0 }),
    "Partial",
  );
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 10, dispatchedQty: 0, remainingQty: 0 }),
    "Not dispatched",
  );
  assert.equal(
    classifyPoFulfillmentStatus({ orderedQty: 0, dispatchedQty: 0, remainingQty: 0 }),
    "Not dispatched",
  );
});

test("buildDcSelectableCustomerPos aggregates quantities, computes remaining math, and filters by remaining balance unless includePoId matches", () => {
  const rows = [
    {
      id: "po-not-dispatched",
      poNumber: "PO-001",
      receivedDate: new Date("2026-12-01T00:00:00.000Z"),
      branchId: "branch-1",
      customerId: "cust-1",
      customer: { companyName: "Acme Corp" },
      lines: [
        { id: "l1", orderedQty: 5 },
        { id: "l2", orderedQty: 5 },
      ],
    },
    {
      id: "po-partial",
      poNumber: "PO-002",
      receivedDate: new Date("2026-12-02T00:00:00.000Z"),
      branchId: "branch-1",
      customerId: "cust-2",
      customer: { companyName: "Beta Ltd" },
      lines: [{ id: "l3", orderedQty: 10 }],
    },
    {
      id: "po-full",
      poNumber: "PO-003",
      receivedDate: new Date("2026-12-03T00:00:00.000Z"),
      branchId: "branch-1",
      customerId: "cust-3",
      customer: { companyName: "Gamma Inc" },
      lines: [{ id: "l4", orderedQty: 8 }],
    },
  ];

  const dispatched = new Map<string, number>([
    ["l3", 4],
    ["l4", 6],
  ]);
  const draftReserved = new Map<string, number>([
    ["l1", 2],
    ["l3", 3],
    ["l4", 2],
  ]);

  // Create mode (no includePoId): po-full has remaining 0 so it is excluded
  const createItems = buildDcSelectableCustomerPos(rows, dispatched, draftReserved);
  assert.equal(createItems.length, 2);
  assert.deepEqual(
    createItems.map((i) => ({
      id: i.id,
      orderedQty: i.orderedQty,
      dispatchedQty: i.dispatchedQty,
      draftReservedQty: i.draftReservedQty,
      remainingQty: i.remainingQty,
      fulfillmentStatus: i.fulfillmentStatus,
    })),
    [
      {
        id: "po-not-dispatched",
        orderedQty: 10,
        dispatchedQty: 0,
        draftReservedQty: 2,
        remainingQty: 8,
        fulfillmentStatus: "Not dispatched",
      },
      {
        id: "po-partial",
        orderedQty: 10,
        dispatchedQty: 4,
        draftReservedQty: 3,
        remainingQty: 3,
        fulfillmentStatus: "Partial",
      },
    ],
  );

  // Edit mode (includePoId = "po-full"): po-full is preserved with Partial status (6 of 8 dispatched, 2 draft-reserved)
  const editItems = buildDcSelectableCustomerPos(
    rows,
    dispatched,
    draftReserved,
    "po-full",
  );
  assert.equal(editItems.length, 3);
  assert.equal(editItems[2]?.id, "po-full");
  assert.equal(editItems[2]?.remainingQty, 0);
  assert.equal(editItems[2]?.fulfillmentStatus, "Partial");
});

test("DcSelectableQueryDto validates optional branchId, includePoId, excludeDcId, and search", () => {
  const valid = DcSelectableQueryDto.parse({
    branchId: "all",
    includePoId: "ckzzzzzzzzzzzzzzzzzzzzzzz",
    excludeDcId: "ckyyyyyyyyyyyyyyyyyyyyyyy",
    search: "  PO-100  ",
  });
  assert.equal(valid.branchId, "all");
  assert.equal(valid.search, "PO-100");

  assert.throws(() =>
    DcSelectableQueryDto.parse({ includePoId: "not-a-cuid" }),
  );
});

test("customer-pos router and service enforce branch scope and permissions on delivery-challan-selectable", () => {
  const routerSource = fs.readFileSync(
    path.resolve("src/modules/customer-pos/router.mts"),
    "utf8",
  );
  assert.match(routerSource, /"\/delivery-challan-selectable"/);
  assert.match(routerSource, /requireModulePermission\(AppModule\.CUSTOMER_POS,\s*"view"\)/);
  assert.match(
    routerSource,
    /requireAnyModulePermission\(\[\s*\[AppModule\.DELIVERY_CHALLANS,\s*"create"\],\s*\[AppModule\.DELIVERY_CHALLANS,\s*"edit"\],\s*\]\)/,
  );

  const serviceSource = fs.readFileSync(
    path.resolve("src/modules/customer-pos/service.mts"),
    "utf8",
  );
  assert.match(
    serviceSource,
    /listDeliveryChallanSelectable[\s\S]*resolveBranchFilter\(actor,\s*query\.branchId\)/,
  );
  assert.match(
    serviceSource,
    /listDeliveryChallanSelectable[\s\S]*const limit = Math\.min\(Math\.max\(query\.limit \?\? 50, 1\), 100\);[\s\S]*const scanTake = Math\.min\(limit \* 5, 500\);[\s\S]*take:\s*scanTake/,
  );
  assert.match(
    serviceSource,
    /listDeliveryChallanSelectable[\s\S]*id:\s*query\.includePoId[\s\S]*\.\.\.branchFilter/,
  );
});

test("DcSelectableQueryDto enforces bounded limit (1..100)", () => {
  assert.equal(DcSelectableQueryDto.parse({ limit: "25" }).limit, 25);
  assert.equal(DcSelectableQueryDto.parse({ limit: 100 }).limit, 100);
  assert.throws(() => DcSelectableQueryDto.parse({ limit: 0 }));
  assert.throws(() => DcSelectableQueryDto.parse({ limit: 101 }));
});

test("CustomerPoService.getById gates linked DC metadata on DELIVERY_CHALLANS:view and branch scope", () => {
  const serviceSource = fs.readFileSync(
    path.resolve("src/modules/customer-pos/service.mts"),
    "utf8",
  );
  assert.match(
    serviceSource,
    /canViewDeliveryChallans\(actor: JWTPayload\)[\s\S]*AppModule\.DELIVERY_CHALLANS,\s*"view"/,
  );
  assert.match(
    serviceSource,
    /async getById\([\s\S]*const canViewDcs = await this\.canViewDeliveryChallans\(actor\);[\s\S]*const dcBranchFilter = canViewDcs[\s\S]*resolveBranchFilter\(actor\)[\s\S]*canViewDcs[\s\S]*prisma\.deliveryChallan\.findMany\([\s\S]*\.\.\.\(dcBranchFilter \?\? \{\}\)[\s\S]*: Promise\.resolve\(\[\]\)/,
  );
});

test("getDeliveryChallanPrefill allows excludeDcId in a different branch from the PO when actor can access both", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const { default: customerPoService } = await import("../src/modules/customer-pos/service.mts");
  const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;
  const origDcFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origGetDispatched = customerPoService.getDispatchedQtyByPoLineIds;
  const origGetDraftReserved = customerPoService.getDraftReservedQtyByPoLineIds;

  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch-1",
    isActive: true,
    isDeleted: false,
  })) as any;

  prisma.customerPurchaseOrder.findFirst = (async () => ({
    id: "po-1",
    poNumber: "PO-001",
    receivedDate: new Date("2026-12-01T00:00:00.000Z"),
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
    lines: [],
  })) as any;
  prisma.deliveryChallan.findFirst = (async () => ({
    id: "dc-other-branch",
    customerId: "cust-1",
    branchId: "branch-2",
  })) as any;
  customerPoService.getDispatchedQtyByPoLineIds = async () => new Map();
  customerPoService.getDraftReservedQtyByPoLineIds = async () => new Map();

  try {
    const adminActor = {
      id: "admin-1",
      email: "admin@example.com",
      name: "Admin",
      role: "SUPER_ADMIN",
      isSystemAdmin: true,
      branchId: "branch-1",
      permissions: ["CUSTOMER_POS:view"],
    } as any;
    const prefill = await customerPoService.getDeliveryChallanPrefill(
      "po-1",
      adminActor,
      "dc-other-branch",
    );
    assert.equal(prefill.poId, "po-1");
  } finally {
    prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
    prisma.deliveryChallan.findFirst = origDcFindFirst;
    prisma.branch.findFirst = origBranchFindFirst;
    customerPoService.getDispatchedQtyByPoLineIds = origGetDispatched;
    customerPoService.getDraftReservedQtyByPoLineIds = origGetDraftReserved;
  }
});

test("DeliveryChallanCreateEdit gates PO queries and selector on CUSTOMER_POS:view", () => {
  const frontendSource = fs.readFileSync(
    path.resolve("../frontend/src/views/SuperAdmin/DeliveryChallans/CreateEdit/index.jsx"),
    "utf8",
  );
  assert.match(frontendSource, /const canViewCustomerPos = can\(MODULE\.CUSTOMER_POS, "view"\);/);
  assert.match(frontendSource, /skip: !canViewCustomerPos \|\| \(isEdit && !existing\)/);
  assert.match(frontendSource, /skip: !canViewCustomerPos \|\| !effectivePoId/);
  assert.match(frontendSource, /missingPoViewForLinkedDc/);
  assert.match(frontendSource, /poPrefillErrorForLinkedDc/);
  assert.match(frontendSource, /effectivePoId && canViewCustomerPos && poPrefillError/);
});

test("listDeliveryChallanSelectable uses bounded scanTake, caps results at limit, and prioritizes includePoId", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const { default: customerPoService } = await import("../src/modules/customer-pos/service.mts");
  const origPoFindMany = prisma.customerPurchaseOrder.findMany;
  const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;
  const origDcLineGroupBy = prisma.deliveryChallanLineItem.groupBy;
  const origBranchFindFirst = prisma.branch.findFirst;

  const seenTakes: number[] = [];
  const makePo = (id: string, poNumber: string, lineId: string, orderedQty: number) => ({
    id,
    poNumber,
    receivedDate: new Date("2026-12-01T00:00:00.000Z"),
    branchId: "branch-1",
    customerId: "cust-1",
    customer: { companyName: "Acme Corp" },
    lines: [{ id: lineId, orderedQty }],
  });

  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch-1",
    isActive: true,
    isDeleted: false,
  })) as any;

  // 2 fulfilled newer POs, 3 selectable older POs, plus 1 fully fulfilled includePoId at the end
  prisma.customerPurchaseOrder.findMany = (async (args: any) => {
    seenTakes.push(args.take);
    return [
      makePo("po-full-1", "PO-FULL-1", "line-full-1", 5),
      makePo("po-full-2", "PO-FULL-2", "line-full-2", 5),
      makePo("po-open-1", "PO-OPEN-1", "line-open-1", 5),
      makePo("po-open-2", "PO-OPEN-2", "line-open-2", 5),
      makePo("po-open-3", "PO-OPEN-3", "line-open-3", 5),
      makePo("po-included-full", "PO-INC-FULL", "line-inc-full", 5),
    ];
  }) as any;

  prisma.customerPurchaseOrder.findFirst = (async () => null) as any;

  let groupByCall = 0;
  prisma.deliveryChallanLineItem.groupBy = (async () => {
    groupByCall += 1;
    // First call in Promise.all is DISPATCHED, second is DRAFT
    if (groupByCall % 2 === 1) {
      return [
        { customerPoLineId: "line-full-1", _sum: { quantity: 5 } },
        { customerPoLineId: "line-full-2", _sum: { quantity: 5 } },
        { customerPoLineId: "line-inc-full", _sum: { quantity: 5 } },
      ];
    }
    return [];
  }) as any;

  try {
    const adminActor = {
      id: "admin-1",
      email: "admin@example.com",
      name: "Admin",
      role: "SUPER_ADMIN",
      isSystemAdmin: true,
      branchId: "branch-1",
      permissions: ["CUSTOMER_POS:view"],
    } as any;

    const results = await customerPoService.listDeliveryChallanSelectable(adminActor, {
      limit: 2,
      includePoId: "po-included-full",
    });

    assert.deepEqual(seenTakes, [10]);
    assert.equal(results.length, 2);
    assert.equal(results[0].id, "po-included-full");
    assert.equal(results[0].fulfillmentStatus, "Fully dispatched");
    assert.equal(results[1].id, "po-open-1");
  } finally {
    prisma.customerPurchaseOrder.findMany = origPoFindMany;
    prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
    prisma.deliveryChallanLineItem.groupBy = origDcLineGroupBy;
    prisma.branch.findFirst = origBranchFindFirst;
  }
});

test("mapCustomerPoToDcPrefill resolves pocPhone with primary precedence, legacy fallback, and named-secondary exclusion", async () => {
  const { mapCustomerPoToDcPrefill } = await import("../src/modules/customer-pos/service.mts");
  const baseRow = {
    id: "po-1",
    poNumber: "PO-001",
    receivedDate: new Date("2026-01-01T00:00:00.000Z"),
    branchId: "branch-1",
    customerId: "cust-1",
    quotationId: null,
    quotation: null,
    lines: [],
  };

  const primary = mapCustomerPoToDcPrefill({
    ...baseRow,
    customer: {
      companyName: "Acme",
      address: null,
      city: null,
      pocName: "Primary",
      pocPhone: "9876543210",
      secondaryPocName: "Secondary",
      secondaryPocPhone: "9123456789",
      gstNumber: null,
    },
  });
  assert.equal(primary.pocPhone, "9876543210");

  const legacyFallback = mapCustomerPoToDcPrefill({
    ...baseRow,
    customer: {
      companyName: "Legacy Co",
      address: null,
      city: null,
      pocName: "Primary",
      pocPhone: null,
      secondaryPocName: null,
      secondaryPocPhone: "9123456789",
      gstNumber: null,
    },
  });
  assert.equal(legacyFallback.pocPhone, "9123456789");

  const namedSecondaryExcluded = mapCustomerPoToDcPrefill({
    ...baseRow,
    customer: {
      companyName: "Named Secondary Co",
      address: null,
      city: null,
      pocName: "Primary",
      pocPhone: "   ",
      secondaryPocName: "Jane Doe",
      secondaryPocPhone: "9123456789",
      gstNumber: null,
    },
  });
  assert.equal(namedSecondaryExcluded.pocPhone, null);
});
