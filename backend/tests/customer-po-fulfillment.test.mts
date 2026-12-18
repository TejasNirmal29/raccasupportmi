import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const {
  mapCustomerPoToDcPrefill,
  applyCustomerPoLineUpdatesInTx,
  lockCustomerPoHeaderInTx,
} = await import("../src/modules/customer-pos/service.mts");
const {
  validateCustomerPoFulfillment,
  runCreateDeliveryChallanTx,
  runUpdateDeliveryChallanTx,
} = await import("../src/modules/delivery-challans/service.mts");
const { CreateDeliveryChallanDto } = await import(
  "../src/modules/delivery-challans/dto.mts"
);
const { UpdateCustomerPoDto } = await import(
  "../src/modules/customer-pos/dto.mts"
);

test("mapCustomerPoToDcPrefill maps PO lines with ordered, dispatched, and remaining quantities", () => {
  const prefill = mapCustomerPoToDcPrefill({
    id: "po-1",
    poNumber: "PO-2026-001",
    receivedDate: new Date("2026-12-15"),
    branchId: "branch-1",
    customerId: "cust-1",
    quotationId: "quote-1",
    customer: {
      companyName: "Acme Corp",
      address: "123 Main St",
      city: "Bengaluru",
      pocName: "Alice",
      pocPhone: "9999999999",
      gstNumber: "29ABCDE1234F1Z5",
    },
    quotation: {
      id: "quote-1",
      quoteNo: "QT-001",
      isDeleted: false,
    },
    lines: [
      {
        id: "pol-1",
        productId: "prod-1",
        description: "Barcode Scanner",
        sku: "SCN-01",
        hsnSac: "8471",
        uom: "Nos",
        orderedQty: 10,
        dispatchedQty: 4,
        product: {
          name: "Barcode Scanner",
          sku: "SCN-01",
          requireSerialNumbers: true,
        },
      },
      {
        id: "pol-2",
        productId: "prod-2",
        description: "Thermal Paper Roll",
        sku: "TPR-01",
        hsnSac: "4811",
        uom: "Roll",
        orderedQty: 5,
        dispatchedQty: 5,
        product: {
          name: "Thermal Paper Roll",
          sku: "TPR-01",
          requireSerialNumbers: false,
        },
      },
    ],
  });

  assert.equal(prefill.hasLinkedProducts, true);
  assert.equal(prefill.lines.length, 2);
  assert.deepEqual(prefill.lines[0], {
    customerPoLineId: "pol-1",
    productId: "prod-1",
    productName: "Barcode Scanner",
    sku: "SCN-01",
    description: "Barcode Scanner",
    hsnSac: "8471",
    uom: "Nos",
    orderedQty: 10,
    dispatchedQty: 4,
    draftReservedQty: 0,
    remainingQty: 6,
    quantity: 6,
    requireSerialNumbers: true,
  });
  assert.equal(prefill.lines[1].remainingQty, 0);
  assert.equal(prefill.lines[1].requireSerialNumbers, false);
});

function createMockDb(options: {
  po?: { id: string; customerId: string; branchId: string } | null;
  poLines?: Array<{
    id: string;
    productId: string;
    orderedQty: number;
    description: string;
  }>;
  dispatchedSums?: Array<{ customerPoLineId: string; sum: number }>;
}) {
  let rawLockCalled = false;
  const db = {
    customerPurchaseOrder: {
      findFirst: async () => options.po ?? null,
    },
    customerPurchaseOrderLine: {
      findMany: async () => options.poLines ?? [],
    },
    deliveryChallanLineItem: {
      groupBy: async () =>
        (options.dispatchedSums ?? []).map((item) => ({
          customerPoLineId: item.customerPoLineId,
          _sum: { quantity: item.sum },
        })),
    },
    $queryRaw: async () => {
      rawLockCalled = true;
      return options.poLines ?? [];
    },
  };
  return { db: db as never, wasRawLockCalled: () => rawLockCalled };
}

test("validateCustomerPoFulfillment allows partial multi-DC fulfillment within orderedQty", async () => {
  const { db, wasRawLockCalled } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
    poLines: [
      { id: "pol-1", productId: "prod-1", orderedQty: 10, description: "Scanner" },
    ],
    dispatchedSums: [{ customerPoLineId: "pol-1", sum: 4 }],
  });

  await validateCustomerPoFulfillment(db, {
    customerPoId: "po-1",
    customerId: "cust-1",
    branchId: "branch-1",
    lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 6 }],
    lockPoLines: true,
  });

  assert.equal(wasRawLockCalled(), true);
});

test("validateCustomerPoFulfillment rejects exceeding orderedQty", async () => {
  const { db } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
    poLines: [
      { id: "pol-1", productId: "prod-1", orderedQty: 10, description: "Scanner" },
    ],
    dispatchedSums: [{ customerPoLineId: "pol-1", sum: 7 }],
  });

  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(db, {
        customerPoId: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
        lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 4 }],
      }),
    /exceeds remaining Customer PO quantity/,
  );
});

test("validateCustomerPoFulfillment rejects customer mismatch", async () => {
  const { db } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
  });

  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(db, {
        customerPoId: "po-1",
        customerId: "cust-2",
        branchId: "branch-1",
        lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 1 }],
      }),
    /does not match the selected customer/,
  );
});

test("validateCustomerPoFulfillment rejects duplicate customerPoLineId in same DC", async () => {
  const { db } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
    poLines: [
      { id: "pol-1", productId: "prod-1", orderedQty: 10, description: "Scanner" },
    ],
  });

  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(db, {
        customerPoId: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
        lines: [
          { customerPoLineId: "pol-1", productId: "prod-1", quantity: 2 },
          { customerPoLineId: "pol-1", productId: "prod-1", quantity: 3 },
        ],
      }),
    /Duplicate Customer PO product line/,
  );
});

test("applyCustomerPoLineUpdatesInTx locks lines FOR UPDATE and rejects removing or under-sizing a concurrently dispatched line", async () => {
  const lockedLines = [
    {
      id: "pol-1",
      productId: "prod-1",
      description: "Barcode Scanner",
      orderedQty: 10,
    },
  ];
  let lockAcquired = false;
  let mutated = false;

  const tx = {
    $queryRaw: async () => {
      lockAcquired = true;
      return lockedLines;
    },
    deliveryChallanLineItem: {
      groupBy: async () => {
        assert.equal(
          lockAcquired,
          true,
          "FOR UPDATE lock must be acquired before recalculating dispatched qty",
        );
        // Simulate a concurrent DC dispatch that committed before this tx acquired the lock
        return [{ customerPoLineId: "pol-1", _sum: { quantity: 6 } }];
      },
    },
    customerPurchaseOrderLine: {
      deleteMany: async () => {
        mutated = true;
        return { count: 0 };
      },
      update: async () => {
        mutated = true;
        return {};
      },
      create: async () => {
        mutated = true;
        return {};
      },
    },
  } as never;

  await assert.rejects(
    () => applyCustomerPoLineUpdatesInTx(tx, "po-1", []),
    /already reserved by Delivery Challans/,
  );
  assert.equal(mutated, false);

  lockAcquired = false;
  await assert.rejects(
    () =>
      applyCustomerPoLineUpdatesInTx(tx, "po-1", [
        {
          sortOrder: 0,
          productId: "prod-1",
          description: "Barcode Scanner",
          sku: "SCN-01",
          uom: "Nos",
          hsnSac: "8471",
          orderedQty: 4,
        },
      ]),
    /Ordered quantity for "Barcode Scanner" cannot be less than already reserved Delivery Challan quantity/,
  );
  assert.equal(mutated, false);
});

test("validateCustomerPoFulfillment rejects missing productId on PO-linked line", async () => {
  const { db } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
    poLines: [
      { id: "pol-1", productId: "prod-1", orderedQty: 10, description: "Scanner" },
    ],
  });

  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(db, {
        customerPoId: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
        lines: [{ customerPoLineId: "pol-1", productId: null, quantity: 2 }],
      }),
    /Line item product does not match the Customer PO line product/,
  );
});

test("validateCustomerPoFulfillment and applyCustomerPoLineUpdatesInTx filter dispatched aggregates by customerPoId", async () => {
  let fulfillmentWhere: Record<string, unknown> | undefined;
  const fulfillmentDb = {
    customerPurchaseOrder: {
      findFirst: async () => ({
        id: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
      }),
    },
    customerPurchaseOrderLine: {
      findMany: async () => [
        { id: "pol-1", productId: "prod-1", orderedQty: 10, description: "Scanner" },
      ],
    },
    deliveryChallanLineItem: {
      groupBy: async (args: { where: Record<string, unknown> }) => {
        fulfillmentWhere = args.where;
        return [];
      },
    },
  } as never;

  await validateCustomerPoFulfillment(fulfillmentDb, {
    customerPoId: "po-1",
    customerId: "cust-1",
    branchId: "branch-1",
    lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 2 }],
  });

  assert.equal(
    (fulfillmentWhere?.deliveryChallan as Record<string, unknown>)?.customerPoId,
    "po-1",
  );

  let poEditWhere: Record<string, unknown> | undefined;
  const poEditTx = {
    $queryRaw: async () => [
      {
        id: "pol-1",
        productId: "prod-1",
        description: "Scanner",
        orderedQty: 10,
      },
    ],
    deliveryChallanLineItem: {
      groupBy: async (args: { where: Record<string, unknown> }) => {
        poEditWhere = args.where;
        return [];
      },
      findMany: async () => [],
    },
    customerPurchaseOrderLine: {
      deleteMany: async () => ({ count: 0 }),
      update: async () => ({}),
      create: async () => ({}),
    },
  } as never;

  await applyCustomerPoLineUpdatesInTx(poEditTx, "po-1", [
    {
      sortOrder: 0,
      productId: "prod-1",
      description: "Scanner",
      sku: "SCN-01",
      uom: "Nos",
      hsnSac: "8471",
      orderedQty: 10,
    },
  ]);

  assert.equal(
    (poEditWhere?.deliveryChallan as Record<string, unknown>)?.customerPoId,
    "po-1",
  );
});

test("CreateDeliveryChallanDto accepts backfilled cpol_ and CUID customerPoLineId values and rejects malformed/empty values", () => {
  const basePayload = {
    branchId: "clx1234567890abcdef123456",
    customerId: "clx1234567890abcdef123457",
    customerPoId: "clx1234567890abcdef123458",
    challanDate: "2026-12-15",
  };

  const backfilledId = "cpol_0123456789abcdef0123456789abcdef";
  const backfilledResult = CreateDeliveryChallanDto.safeParse({
    ...basePayload,
    lineItems: [
      {
        description: "Barcode Scanner",
        quantity: 2,
        customerPoLineId: backfilledId,
      },
    ],
  });
  assert.equal(backfilledResult.success, true);
  if (backfilledResult.success) {
    assert.equal(
      backfilledResult.data.lineItems[0]?.customerPoLineId,
      backfilledId,
    );
  }

  const cuidId = "clx1234567890abcdef123459";
  const cuidResult = CreateDeliveryChallanDto.safeParse({
    ...basePayload,
    lineItems: [
      {
        description: "Barcode Scanner",
        quantity: 2,
        customerPoLineId: cuidId,
      },
    ],
  });
  assert.equal(cuidResult.success, true);

  for (const invalidId of ["", "   ", "invalid-id", "12345", "cpol_123"]) {
    const invalidResult = CreateDeliveryChallanDto.safeParse({
      ...basePayload,
      lineItems: [
        {
          description: "Barcode Scanner",
          quantity: 2,
          customerPoLineId: invalidId,
        },
      ],
    });
    assert.equal(
      invalidResult.success,
      false,
      `Expected customerPoLineId "${invalidId}" to be rejected`,
    );
  }
});

test("UpdateCustomerPoDto accepts an edited legacy PO line with cpol_ ID and CUID, and rejects malformed line IDs", () => {
  const legacyId = "cpol_0123456789abcdef0123456789abcdef";
  const productId = "clx1234567890abcdef123456";

  const legacyResult = UpdateCustomerPoDto.safeParse({
    lines: [
      {
        id: legacyId,
        productId,
        description: "Edited Legacy Scanner",
        orderedQty: 5,
      },
    ],
  });
  assert.equal(legacyResult.success, true);
  if (legacyResult.success) {
    assert.equal(legacyResult.data.lines?.[0]?.id, legacyId);
  }

  const cuidResult = UpdateCustomerPoDto.safeParse({
    lines: [
      {
        id: "clx1234567890abcdef123459",
        productId,
        description: "Edited CUID Scanner",
        orderedQty: 3,
      },
    ],
  });
  assert.equal(cuidResult.success, true);

  for (const invalidId of ["", "   ", "cpol_123", "dpol_0123456789abcdef0123456789abcdef", "bad-id"]) {
    const invalidResult = UpdateCustomerPoDto.safeParse({
      lines: [
        {
          id: invalidId,
          productId,
          description: "Invalid Line",
          orderedQty: 1,
        },
      ],
    });
    assert.equal(
      invalidResult.success,
      false,
      `Expected PO line id "${invalidId}" to be rejected`,
    );
  }
});

test("applyCustomerPoLineUpdatesInTx rejects deleting an unshipped PO line referenced by an active DRAFT DC", async () => {
  let draftWhere: Record<string, unknown> | undefined;
  let deleteManyCalled = false;

  const tx = {
    $queryRaw: async () => [
      {
        id: "cpol_0123456789abcdef0123456789abcdef",
        productId: "prod-1",
        description: "Barcode Scanner",
        orderedQty: 10,
      },
    ],
    deliveryChallanLineItem: {
      groupBy: async () => [],
      findMany: async (args: { where: Record<string, unknown> }) => {
        draftWhere = args.where;
        return [
          {
            customerPoLineId: "cpol_0123456789abcdef0123456789abcdef",
            deliveryChallan: { dcNo: "DC-2026-0001" },
          },
        ];
      },
    },
    customerPurchaseOrderLine: {
      deleteMany: async () => {
        deleteManyCalled = true;
        return { count: 1 };
      },
      update: async () => ({}),
      create: async () => ({}),
    },
  } as never;

  await assert.rejects(
    () => applyCustomerPoLineUpdatesInTx(tx, "po-1", []),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /DC-2026-0001/);
      assert.match(err.message, /Barcode Scanner/);
      return true;
    },
  );

  assert.equal(deleteManyCalled, false);
  assert.deepEqual(draftWhere?.deliveryChallan, {
    isDeleted: false,
    status: "DRAFT",
    customerPoId: "po-1",
  });
});

test("toCustomerPoCatalogProduct omits purchasePrice while preserving catalog fields", async () => {
  const { toCustomerPoCatalogProduct } = await import(
    "@modules/customer-pos/service.mts"
  );
  const safe = toCustomerPoCatalogProduct({
    id: "prod-1",
    name: "Thermal Printer",
    sku: "TP-01",
    unit: "Nos",
    hsnSac: "8443",
    sellingPrice: 12000,
    purchasePrice: 8500,
    gstRate: 18,
    trackSerial: true,
    isActive: true,
  } as never);

  assert.equal("purchasePrice" in safe, false);
  assert.equal("sellingPrice" in safe, false);
  assert.equal("gstRate" in safe, false);
  assert.equal(safe.id, "prod-1");
  assert.equal(safe.name, "Thermal Printer");
  assert.equal(safe.sku, "TP-01");
});

test("inventory product search omits CUSTOMER_POS while customer-pos catalog-products grants it", async () => {
  const fs = await import("fs");
  const path = await import("path");
  const invRouter = fs.readFileSync(
    path.resolve(process.cwd(), "src/modules/inventory/router.mts"),
    "utf8",
  );
  const poRouter = fs.readFileSync(
    path.resolve(process.cwd(), "src/modules/customer-pos/router.mts"),
    "utf8",
  );
  const searchBlock = invRouter.slice(
    invRouter.indexOf('"/products/search"'),
    invRouter.indexOf('"/products/template"'),
  );
  assert.equal(searchBlock.includes("AppModule.CUSTOMER_POS"), false);
  assert.equal(poRouter.includes('"/catalog-products"'), true);
  assert.equal(poRouter.includes("AppModule.CUSTOMER_POS"), true);
});

test("pending DC backfill SQL enforces non-empty, non-null, unique productId, and 1-to-1 PO line predicates", async () => {
  const fs = await import("fs");
  const path = await import("path");
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "prisma/migrations/20261215120000_customer_po_lines_and_dc_fulfillment/migration.sql",
    ),
    "utf8",
  );
  assert.match(sql, /matched_pos AS/i);
  assert.doesNotMatch(
    sql,
    /WITH matched_pos AS \(\s*SELECT[\s\S]*?WHERE\s+"isDeleted"\s*=\s*false/i,
  );
  assert.match(
    sql,
    /HAVING COUNT\(\*\)\s*=\s*1\s*AND BOOL_AND\("isDeleted"\s*=\s*false\)/i,
  );
  assert.match(sql, /eligible_dcs AS/i);
  assert.match(sql, /AND EXISTS \(\s*SELECT 1\s*FROM "delivery_challan_line_items"/i);
  assert.match(sql, /dcli\."productId" IS NULL/i);
  assert.match(sql, /GROUP BY dcli\."productId"\s*HAVING COUNT\(\*\) > 1/i);
  assert.match(sql, /customer_purchase_order_lines" cpol[\s\S]*<> 1/i);
});

test("assertNoLinkedDeliveryChallansInTx rejects with 409 when a non-deleted DC references the PO", async () => {
  const { assertNoLinkedDeliveryChallansInTx } = await import(
    "@modules/customer-pos/service.mts"
  );
  const tx = {
    deliveryChallan: {
      findFirst: async () => ({ id: "dc-1", dcNo: "DC-2026-0099" }),
    },
  } as never;

  await assert.rejects(
    () =>
      assertNoLinkedDeliveryChallansInTx(
        tx,
        "po-1",
        "Cannot delete a Customer PO that is linked to a Delivery Challan",
      ),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal((err as { statusCode?: number }).statusCode, 409);
      assert.match(err.message, /DC-2026-0099/);
      return true;
    },
  );
});

test("validateCustomerPoFulfillment locks PO header FOR UPDATE before PO lines FOR UPDATE", async () => {
  const { validateCustomerPoFulfillment } = await import(
    "@modules/delivery-challans/service.mts"
  );
  const lockQueries: string[] = [];
  const db = {
    $queryRaw: async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      lockQueries.push(sql);
      if (sql.includes('"customer_purchase_order_lines"')) {
        return [
          {
            id: "cpol_1",
            productId: "prod-1",
            orderedQty: 5,
            description: "Item 1",
          },
        ];
      }
      return [{ id: "po-1" }];
    },
    customerPurchaseOrder: {
      findFirst: async () => ({
        id: "po-1",
        customerId: "cust-1",
        branchId: "branch-1",
      }),
    },
    customerPurchaseOrderLine: {
      findMany: async () => [],
    },
    deliveryChallanLineItem: {
      groupBy: async () => [],
    },
  } as never;

  await validateCustomerPoFulfillment(db, {
    customerPoId: "po-1",
    customerId: "cust-1",
    branchId: "branch-1",
    lines: [{ customerPoLineId: "cpol_1", productId: "prod-1", quantity: 2 }],
    lockPoLines: true,
  });

  assert.equal(lockQueries.length, 2);
  assert.match(lockQueries[0], /"customer_purchase_orders"[\s\S]*FOR UPDATE/);
  assert.match(lockQueries[1], /"customer_purchase_order_lines"[\s\S]*FOR UPDATE/);
});

test("UpdateCustomerPoDto accepts 10000-char line description matching quotation max", async () => {
  const { UpdateCustomerPoDto } = await import("@modules/customer-pos/dto.mts");
  const parsed = UpdateCustomerPoDto.parse({
    lines: [
      {
        productId: "clxxxxxxxxxxxxxxxxxxxxxxxxx",
        description: "x".repeat(10000),
        orderedQty: 1,
      },
    ],
  });
  assert.equal(parsed.lines?.[0]?.description?.length, 10000);
});

test("runCreateDeliveryChallanTx locks and revalidates linked PO inside tx before creating DC", async () => {
  const events: string[] = [];
  let capturedParams: unknown = null;

  const mockTx = {
    deliveryChallan: {
      findFirst: async () => null,
      create: async () => {
        events.push("dc.create");
        return { id: "dc-1" };
      },
    },
    idCounter: {
      findUnique: async () => ({ prefix: "DC", lastValue: 1 }),
      create: async () => ({}),
      update: async () => ({}),
    },
    $queryRaw: async () => [],
    $executeRaw: async () => 1,
  } as never;

  await runCreateDeliveryChallanTx(
    mockTx,
    {
      dto: {
        dcNo: "DC-001",
        customerId: "cust-1",
        challanDate: new Date("2026-12-15"),
        customerPoId: "po-1",
        lineItems: [],
      } as never,
      branchId: "branch-1",
      lines: [
        {
          customerPoLineId: "cpol-1",
          productId: "prod-1",
          description: "Scanner",
          quantity: 2,
        } as never,
      ],
      signatoryName: null,
      signatoryMode: "EMPTY" as never,
      actor: { id: "user-1", role: "SUPER_ADMIN" } as never,
    },
    {
      validatePoFulfillment: async (db, params) => {
        assert.equal(db, mockTx);
        events.push("validatePoFulfillment");
        capturedParams = params;
      },
    },
  );

  assert.deepEqual(events, ["validatePoFulfillment", "dc.create"]);
  assert.deepEqual(capturedParams, {
    customerPoId: "po-1",
    customerId: "cust-1",
    branchId: "branch-1",
    lines: [
      {
        customerPoLineId: "cpol-1",
        productId: "prod-1",
        quantity: 2,
      },
    ],
    lockPoLines: true,
    actor: { id: "user-1", role: "SUPER_ADMIN" },
  });
});

test("runUpdateDeliveryChallanTx locks DC then revalidates effective PO inside tx before updating DC", async () => {
  const events: string[] = [];
  let capturedParams: unknown = null;

  const mockTx = {
    deliveryChallanLineItem: {
      deleteMany: async () => {
        events.push("lineItems.deleteMany");
        return { count: 1 };
      },
    },
    deliveryChallan: {
      update: async () => {
        events.push("dc.update");
        return { id: "dc-1" };
      },
    },
  } as never;

  await runUpdateDeliveryChallanTx(
    mockTx,
    {
      id: "dc-1",
      dto: {
        customerId: "cust-2",
      } as never,
      branchId: "branch-1",
      lines: null,
    },
    {
      lockDc: async (tx, id) => {
        assert.equal(tx, mockTx);
        assert.equal(id, "dc-1");
        events.push("lockDc");
        return {
          id: "dc-1",
          status: "DRAFT",
          customerPoId: "po-1",
          customerId: "cust-1",
          branchId: "branch-1",
          lineItems: [
            {
              customerPoLineId: "cpol-1",
              productId: "prod-1",
              quantity: 3,
            },
          ],
        } as never;
      },
      validatePoFulfillment: async (db, params) => {
        assert.equal(db, mockTx);
        events.push("validatePoFulfillment");
        capturedParams = params;
      },
    },
  );

  assert.deepEqual(events, ["lockDc", "validatePoFulfillment", "dc.update"]);
  assert.deepEqual(capturedParams, {
    customerPoId: "po-1",
    customerId: "cust-2",
    branchId: "branch-1",
    lines: [
      {
        customerPoLineId: "cpol-1",
        productId: "prod-1",
        quantity: 3,
      },
    ],
    excludeDcId: "dc-1",
    lockPoLines: true,
  });
});

test("runUpdateDeliveryChallanTx rejects PO line references when customerPoId is cleared", async () => {
  const mockTx = {
    deliveryChallan: {
      update: async () => {
        throw new Error("should not update");
      },
    },
  } as never;

  await assert.rejects(
    () =>
      runUpdateDeliveryChallanTx(
        mockTx,
        {
          id: "dc-1",
          dto: {
            customerPoId: null,
          } as never,
          branchId: "branch-1",
          lines: null,
        },
        {
          lockDc: async () =>
            ({
              id: "dc-1",
              status: "DRAFT",
              customerPoId: "po-1",
              customerId: "cust-1",
              branchId: "branch-1",
              lineItems: [
                {
                  customerPoLineId: "cpol-1",
                  productId: "prod-1",
                  quantity: 3,
                },
              ],
            }) as never,
        },
      ),
    /Customer PO line references are not allowed/,
  );
});

test("lockCustomerPoHeaderInTx throws 404 AppError when no active PO row is locked", async () => {
  await assert.rejects(
    () =>
      lockCustomerPoHeaderInTx(
        {
          $queryRaw: (async () => []) as never,
        },
        "po-deleted",
      ),
    (err: unknown) =>
      err instanceof Error &&
      err.message === "Customer PO not found" &&
      (err as { statusCode?: number }).statusCode === 404,
  );
});


test("CreateDeliveryChallanDto and UpdateDeliveryChallanDto reject duplicate serial numbers across separate lines (case-insensitive)", async () => {
  const { UpdateDeliveryChallanDto } = await import(
    "../src/modules/delivery-challans/dto.mts"
  );

  const duplicateLines = [
    {
      description: "Scanner A",
      quantity: 1,
      serials: [{ serialNumber: "SN-ABC-001" }],
    },
    {
      description: "Scanner B",
      quantity: 1,
      serials: [
        {
          inventorySerialId: "clx1234567890abcdef123456",
          serialNumber: "sn-abc-001",
        },
      ],
    },
  ];

  const createResult = CreateDeliveryChallanDto.safeParse({
    customerId: "clx1234567890abcdef123456",
    challanDate: "2026-12-16",
    lineItems: duplicateLines,
  });
  assert.equal(createResult.success, false);

  const updateResult = UpdateDeliveryChallanDto.safeParse({
    lineItems: duplicateLines,
  });
  assert.equal(updateResult.success, false);
});

test("validateCustomerPoFulfillment denies actor without CUSTOMER_POS:view", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const origUserFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = (async () => ({
    id: "user-dc-only",
    isSystemAdmin: false,
    isActive: true,
    isDeleted: false,
    role: { permissions: [{ module: "DELIVERY_CHALLANS", canView: true, canCreate: true, canEdit: true, canDelete: false }] },
  })) as any;

  const { db } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
    poLines: [{ id: "pol-1", productId: "prod-1", orderedQty: 5, description: "Item" }],
  });
  const actorWithoutPoView = {
    id: "user-dc-only",
    email: "dc@example.com",
    name: "DC Only",
    role: "SUPER_ADMIN",
    isSystemAdmin: false,
    branchId: "branch-1",
    permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:create"],
  } as any;

  try {
    await assert.rejects(
      () =>
        validateCustomerPoFulfillment(db as any, {
          customerPoId: "po-1",
          customerId: "cust-1",
          branchId: "branch-1",
          lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 1 }],
          actor: actorWithoutPoView,
        }),
      (err: any) => err.statusCode === 403 && /Customer POs/i.test(err.message),
    );
  } finally {
    prisma.user.findUnique = origUserFindUnique;
  }
});

test("validateCustomerPoFulfillment allows PO and DC in different branches when actor can access both", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const origUserFindUnique = prisma.user.findUnique;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origUserBranchFindMany = prisma.userBranch.findMany;
  prisma.user.findUnique = (async () => ({
    id: "admin-1",
    isSystemAdmin: true,
    isActive: true,
    isDeleted: false,
    role: { permissions: [] },
  })) as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch-1",
    isActive: true,
    isDeleted: false,
  })) as any;
  prisma.userBranch.findMany = (async () => [
    { branchId: "branch-1" },
  ]) as any;

  const { db } = createMockDb({
    po: { id: "po-1", customerId: "cust-1", branchId: "branch-1" },
    poLines: [{ id: "pol-1", productId: "prod-1", orderedQty: 5, description: "Item" }],
  });
  const multiBranchAdmin = {
    id: "admin-1",
    email: "admin@example.com",
    name: "Admin",
    role: "SUPER_ADMIN",
    isSystemAdmin: true,
    branchId: "branch-1",
    permissions: ["CUSTOMER_POS:view", "DELIVERY_CHALLANS:create"],
  } as any;

  try {
    await validateCustomerPoFulfillment(db as any, {
      customerPoId: "po-1",
      customerId: "cust-1",
      branchId: "branch-2",
      lines: [{ customerPoLineId: "pol-1", productId: "prod-1", quantity: 2 }],
      actor: multiBranchAdmin,
    });
  } finally {
    prisma.user.findUnique = origUserFindUnique;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.userBranch.findMany = origUserBranchFindMany;
  }
});

test("runUpdateDeliveryChallanTx denies unlinking PO when actor lacks CUSTOMER_POS:view", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const origUserFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = (async () => ({
    id: "user-dc-only",
    isSystemAdmin: false,
    isActive: true,
    isDeleted: false,
    role: {
      permissions: [
        {
          module: "DELIVERY_CHALLANS",
          canView: true,
          canCreate: true,
          canEdit: true,
          canDelete: false,
        },
      ],
    },
  })) as any;

  const mockTx = {
    deliveryChallan: {
      update: async () => {
        throw new Error("should not update");
      },
    },
  } as never;

  const actorWithoutPoView = {
    id: "user-dc-only",
    email: "dc@example.com",
    name: "DC Only",
    role: "STAFF",
    isSystemAdmin: false,
    branchId: "branch-1",
    permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:edit"],
  } as any;

  try {
    await assert.rejects(
      () =>
        runUpdateDeliveryChallanTx(
          mockTx,
          {
            id: "dc-1",
            dto: { customerPoId: null } as never,
            branchId: "branch-1",
            lines: [
              {
                productId: "prod-1",
                description: "Item",
                quantity: 1,
                unitPrice: 100,
                customerPoLineId: null,
              },
            ] as never,
            actor: actorWithoutPoView,
          },
          {
            lockDc: async () =>
              ({
                id: "dc-1",
                status: "DRAFT",
                customerPoId: "po-1",
                customerId: "cust-1",
                branchId: "branch-1",
                lineItems: [],
              }) as never,
          },
        ),
      (err: any) => err.statusCode === 403 && /Customer POs/i.test(err.message),
    );
  } finally {
    prisma.user.findUnique = origUserFindUnique;
  }
});

test("runUpdateDeliveryChallanTx denies unlinking PO when actor lacks old PO branch access", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const origUserFindUnique = prisma.user.findUnique;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origUserBranchFindMany = prisma.userBranch.findMany;
  prisma.user.findUnique = (async () => ({
    id: "user-branch-1",
    isSystemAdmin: false,
    isActive: true,
    isDeleted: false,
    branchId: "branch-1",
    orgRoleId: "org-1",
    orgRole: {
      id: "org-1",
      code: "STAFF",
      name: "Staff",
      audience: "ADMIN",
      isActive: true,
      permissions: [
        {
          module: "DELIVERY_CHALLANS",
          canView: true,
          canCreate: true,
          canEdit: true,
          canApprove: false,
          canDelete: false,
        },
        {
          module: "CUSTOMER_POS",
          canView: true,
          canCreate: false,
          canEdit: false,
          canApprove: false,
          canDelete: false,
        },
      ],
    },
    permissionOverrides: [],
  })) as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch-2",
    isActive: true,
    isDeleted: false,
  })) as any;
  prisma.userBranch.findMany = (async () => [
    { branchId: "branch-1" },
  ]) as any;

  const mockTx = {
    customerPurchaseOrder: {
      findFirst: async () => ({ branchId: "branch-2" }),
    },
    deliveryChallan: {
      update: async () => {
        throw new Error("should not update");
      },
    },
  } as never;

  const actorBranch1Only = {
    id: "user-branch-1",
    email: "b1@example.com",
    name: "Branch 1 User",
    role: "SUPER_ADMIN",
    isSystemAdmin: false,
    branchId: "branch-1",
    permissions: [
      "DELIVERY_CHALLANS:view",
      "DELIVERY_CHALLANS:edit",
      "CUSTOMER_POS:view",
    ],
  } as any;

  try {
    await assert.rejects(
      () =>
        runUpdateDeliveryChallanTx(
          mockTx,
          {
            id: "dc-1",
            dto: { customerPoId: null } as never,
            branchId: "branch-1",
            lines: [
              {
                productId: "prod-1",
                description: "Item",
                quantity: 1,
                unitPrice: 100,
                customerPoLineId: null,
              },
            ] as never,
            actor: actorBranch1Only,
          },
          {
            lockDc: async () =>
              ({
                id: "dc-1",
                status: "DRAFT",
                customerPoId: "po-1",
                customerId: "cust-1",
                branchId: "branch-1",
                lineItems: [],
              }) as never,
          },
        ),
      (err: any) => err.statusCode === 403 && /branch/i.test(err.message),
    );
  } finally {
    prisma.user.findUnique = origUserFindUnique;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.userBranch.findMany = origUserBranchFindMany;
  }
});

test("runUpdateDeliveryChallanTx allows authorized unlink when actor has CUSTOMER_POS:view and old PO branch access", async () => {
  const { prisma } = await import("../src/lib/prisma.mts");
  const origUserFindUnique = prisma.user.findUnique;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origUserBranchFindMany = prisma.userBranch.findMany;
  prisma.user.findUnique = (async () => ({
    id: "user-branch-1",
    isSystemAdmin: false,
    isActive: true,
    isDeleted: false,
    branchId: "branch-1",
    orgRoleId: "org-1",
    orgRole: {
      id: "org-1",
      code: "STAFF",
      name: "Staff",
      audience: "ADMIN",
      isActive: true,
      permissions: [
        {
          module: "DELIVERY_CHALLANS",
          canView: true,
          canCreate: true,
          canEdit: true,
          canApprove: false,
          canDelete: false,
        },
        {
          module: "CUSTOMER_POS",
          canView: true,
          canCreate: false,
          canEdit: false,
          canApprove: false,
          canDelete: false,
        },
      ],
    },
    permissionOverrides: [],
  })) as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch-1",
    isActive: true,
    isDeleted: false,
  })) as any;
  prisma.userBranch.findMany = (async () => [
    { branchId: "branch-1" },
  ]) as any;

  let updatedCalled = false;
  const mockTx = {
    customerPurchaseOrder: {
      findFirst: async () => ({ branchId: "branch-1" }),
    },
    deliveryChallanLineItem: {
      deleteMany: async () => ({ count: 0 }),
    },
    deliveryChallan: {
      update: async () => {
        updatedCalled = true;
        return { id: "dc-1", customerPoId: null };
      },
    },
  } as never;

  const actorBranch1 = {
    id: "user-branch-1",
    email: "b1@example.com",
    name: "Branch 1 User",
    role: "SUPER_ADMIN",
    isSystemAdmin: false,
    branchId: "branch-1",
    permissions: [
      "DELIVERY_CHALLANS:view",
      "DELIVERY_CHALLANS:edit",
      "CUSTOMER_POS:view",
    ],
  } as any;

  try {
    await runUpdateDeliveryChallanTx(
      mockTx,
      {
        id: "dc-1",
        dto: { customerPoId: null } as never,
        branchId: "branch-1",
        lines: [
          {
            productId: "prod-1",
            description: "Item",
            quantity: 1,
            unitPrice: 100,
            customerPoLineId: null,
          },
        ] as never,
        actor: actorBranch1,
      },
      {
        lockDc: async () =>
          ({
            id: "dc-1",
            status: "DRAFT",
            customerPoId: "po-1",
            customerId: "cust-1",
            branchId: "branch-1",
            lineItems: [],
          }) as never,
      },
    );
    assert.equal(updatedCalled, true);
  } finally {
    prisma.user.findUnique = origUserFindUnique;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.userBranch.findMany = origUserBranchFindMany;
  }
});
