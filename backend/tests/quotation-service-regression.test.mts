import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "test-secret";

const { prisma } = await import("../src/lib/prisma.mts");
const { default: quotationService } = await import("../src/modules/quotations/service.mts");

const restorers: Array<() => void> = [];

function stubMethod(target: any, key: string, impl: (...args: any[]) => any) {
  const original = target[key];
  target[key] = impl;
  restorers.push(() => {
    target[key] = original;
  });
}

const actor = {
  id: "user-1",
  role: "SUPER_ADMIN" as const,
  name: "Test Admin",
  isSystemAdmin: true,
  branchId: "branch-1",
};

const defaultSettings = {
  id: "settings-1",
  defaultUom: "No.",
  defaultCurrency: "INR",
  defaultTerms: null,
  salespersonDefaultId: null,
  companyGstin: "27AAHCR6518E1ZB",
  companyGstState: "27",
  companyName: "Racca Infotech",
  companyAddress: "Mumbai",
  companyCity: "Mumbai",
  companyState: "Maharashtra",
  companyPostalCode: "400001",
  companyPhone: "9999999999",
  companyEmail: "test@example.com",
};

const defaultBranch = {
  id: "branch-1",
  name: "Main",
  gstin: "27AAHCR6518E1ZB",
  state: "Maharashtra",
  address: "Mumbai",
  city: "Mumbai",
  postalCode: "400001",
  phone: "9999999999",
  email: "branch@example.com",
};

const defaultCustomer = {
  id: "cust-1",
  name: "Acme Corp",
  companyName: "Acme Corp",
  gstNumber: "27AABCU9603R1ZM",
  address: "Pune",
  city: "Pune",
  state: "Maharashtra",
  postalCode: "411001",
  billingAddress: "Pune",
  billingCity: "Pune",
  billingState: "Maharashtra",
  billingPostalCode: "411001",
  billingGstNumber: "27AABCU9603R1ZM",
  shippingAddress: null,
  shippingCity: null,
  shippingState: null,
  shippingPostalCode: null,
  isDeleted: false,
};

describe("quotationService regression tests", () => {
  afterEach(() => {
    while (restorers.length > 0) {
      restorers.pop()?.();
    }
  });

  it("Case A (create): preserves nonzero discountPercent in stored line data when showDiscount is false", async () => {
    let capturedCreateData: Record<string, any> | undefined;

    stubMethod(prisma.quotationSettings, "findUnique", async () => defaultSettings as any);
    stubMethod(prisma.customer, "findFirst", async () => defaultCustomer as any);
    stubMethod(prisma.customer, "findUnique", async () => defaultCustomer as any);
    stubMethod(prisma.branch, "findFirst", async () => defaultBranch as any);
    stubMethod(prisma.branch, "findUnique", async () => defaultBranch as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.product, "findMany", async () => [] as any);
    stubMethod(prisma.product, "findMany", async () => [
      {
        id: "prod-1",
        name: "Widget",
        isActive: true,
        isDeleted: false,
        deletedAt: null,
        unitPrice: 500,
        purchasePrice: 300,
      },
    ] as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-1" }) as any);
    stubMethod(prisma.quotationStatusHistory, "create", async () => ({ id: "hist-1" }) as any);

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        idCounter: {
          upsert: async () => ({ lastSeq: 1 }),
        },
        quotation: {
          findFirst: async () => null,
          create: async ({ data }: { data: Record<string, any> }) => {
            capturedCreateData = data;
            return { id: "quote-1", ...data, lineItems: [] };
          },
        },
        product: {
          findMany: async () => [],
          findFirst: async () => ({ id: "prod-1", name: "Widget", isDeleted: false }),
          create: async () => ({ id: "prod-1", name: "Widget" }),
        },
      };
      return fn(tx);
    });

    await quotationService.create(
      {
        customerId: "cust-1",
        branchId: "branch-1",
        issueDate: new Date("2026-01-01T00:00:00.000Z"),
        validUntil: new Date("2026-01-31T00:00:00.000Z"),
        gstEnabled: true,
        showDiscount: false,
        showUom: true,
        showSkuHsn: true,
        placeOfSupply: "Maharashtra",
        lineItems: [
          {
            description: "Widget",
            quantity: 2,
            unitPrice: 1000,
            discountPercent: 15,
            gstRate: 18,
          },
        ],
      } as any,
      actor as any,
    );

    assert.ok(capturedCreateData, "tx.quotation.create should be called");
    assert.equal(capturedCreateData.showDiscount, false);
    assert.equal(capturedCreateData.discountTotal, 0);
    assert.equal(capturedCreateData.subtotal, 2000);
    assert.equal(capturedCreateData.lineItems.create[0].discountPercent, 15);
  });

  it("Case A (update): preserves nonzero discountPercent in stored line data when showDiscount is false", async () => {
    let capturedUpdateData: Record<string, any> | undefined;

    const existingQuote = {
      id: "quote-1",
      quoteNo: "QT-001",
      status: "DRAFT",
      version: 1,
      customerId: "cust-1",
      branchId: "branch-1",
      issueDate: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: new Date("2026-01-31T00:00:00.000Z"),
      gstEnabled: true,
      showDiscount: true,
      showUom: true,
      showSkuHsn: true,
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      placeOfSupply: "Maharashtra",
      companyGstState: "27",
      companyGstin: "27AAHCR6518E1ZB",
      referenceNo: null,
      currency: "INR",
      salespersonUserId: null,
      terms: null,
      termsCategory: "GENERAL",
      notes: null,
      fromName: "Test Admin",
      fromTitle: null,
      fromPhone: null,
      fromEmail: null,
      isDeleted: false,
      lineItems: [
        {
          id: "line-1",
          sortOrder: 0,
          description: "Widget",
          quantity: 2,
          unitPrice: 500,
          discountPercent: 12,
          gstRate: 18,
          uom: "No.",
          taxableAmount: 880,
          cgst: 79.2,
          sgst: 79.2,
          igst: 0,
          lineTotal: 1038.4,
        },
      ],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingQuote as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null);
    stubMethod(prisma.quotationSettings, "findUnique", async () => defaultSettings as any);
    stubMethod(prisma.customer, "findFirst", async () => defaultCustomer as any);
    stubMethod(prisma.customer, "findUnique", async () => defaultCustomer as any);
    stubMethod(prisma.branch, "findFirst", async () => defaultBranch as any);
    stubMethod(prisma.branch, "findUnique", async () => defaultBranch as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.product, "findMany", async () => [] as any);
    stubMethod(prisma.product, "findMany", async () => [
      {
        id: "prod-1",
        name: "Widget",
        isActive: true,
        isDeleted: false,
        deletedAt: null,
        unitPrice: 500,
        purchasePrice: 300,
      },
    ] as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-2" }) as any);

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        idCounter: {
          upsert: async () => ({ lastSeq: 1 }),
        },
        quotationLineItem: {
          deleteMany: async () => ({ count: 1 }),
        },
        quotation: {
          updateMany: async () => ({ count: 1 }),
          update: async ({ data }: { data: Record<string, any> }) => {
            capturedUpdateData = data;
            return { id: "quote-1", ...data, lineItems: [] };
          },
        },
        product: {
          findMany: async () => [],
          findFirst: async () => ({ id: "prod-1", name: "Widget", isDeleted: false }),
          create: async () => ({ id: "prod-1", name: "Widget" }),
        },
      };
      return fn(tx);
    });

    await quotationService.update(
      "quote-1",
      {
        showDiscount: false,
        lineItems: [
          {
            description: "Widget",
            quantity: 2,
            unitPrice: 500,
            discountPercent: 12,
            gstRate: 18,
          },
        ],
      } as any,
      actor as any,
    );

    assert.ok(capturedUpdateData, "tx.quotation.update should be called");
    assert.equal(capturedUpdateData.showDiscount, false);
    assert.equal(capturedUpdateData.discountTotal, 0);
    assert.equal(capturedUpdateData.subtotal, 1000);
    assert.equal(capturedUpdateData.lineItems.create[0].discountPercent, 12);
  });

  it("Case B (partial PATCH without lineItems): updates persisted line taxableAmount, cgst, sgst, igst, and lineTotal when placeOfSupply changes", async () => {
    let capturedUpdateData: Record<string, any> | undefined;

    const existingQuote = {
      id: "quote-2",
      quoteNo: "QT-002",
      status: "DRAFT",
      version: 1,
      customerId: "cust-1",
      branchId: "branch-1",
      issueDate: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: new Date("2026-01-31T00:00:00.000Z"),
      gstEnabled: true,
      showDiscount: false,
      showUom: true,
      showSkuHsn: true,
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      placeOfSupply: "Maharashtra",
      companyGstState: "27",
      companyGstin: "27AAHCR6518E1ZB",
      referenceNo: null,
      currency: "INR",
      salespersonUserId: null,
      terms: null,
      termsCategory: "GENERAL",
      notes: null,
      fromName: "Test Admin",
      fromTitle: null,
      fromPhone: null,
      fromEmail: null,
      isDeleted: false,
      lineItems: [
        {
          id: "line-10",
          sortOrder: 0,
          description: "Service",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          gstRate: 18,
          uom: "No.",
          taxableAmount: 1000,
          cgst: 90,
          sgst: 90,
          igst: 0,
          lineTotal: 1180,
        },
      ],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingQuote as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null);
    stubMethod(prisma.quotationSettings, "findUnique", async () => defaultSettings as any);
    stubMethod(prisma.customer, "findFirst", async () => defaultCustomer as any);
    stubMethod(prisma.customer, "findUnique", async () => defaultCustomer as any);
    stubMethod(prisma.branch, "findFirst", async () => defaultBranch as any);
    stubMethod(prisma.branch, "findUnique", async () => defaultBranch as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.product, "findMany", async () => [] as any);
    stubMethod(prisma.product, "findMany", async () => [
      {
        id: "prod-1",
        name: "Widget",
        isActive: true,
        isDeleted: false,
        deletedAt: null,
        unitPrice: 500,
        purchasePrice: 300,
      },
    ] as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-3" }) as any);

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        quotation: {
          updateMany: async () => ({ count: 1 }),
          update: async ({ data }: { data: Record<string, any> }) => {
            capturedUpdateData = data;
            return { id: "quote-2", ...data, lineItems: [] };
          },
        },
        product: {
          findMany: async () => [],
        },
      };
      return fn(tx);
    });

    await quotationService.update(
      "quote-2",
      {
        placeOfSupply: "Karnataka",
      } as any,
      actor as any,
    );

    assert.ok(capturedUpdateData, "tx.quotation.update should be called");
    assert.equal(capturedUpdateData.isInterState, true);
    assert.equal(capturedUpdateData.cgstAmount, 0);
    assert.equal(capturedUpdateData.sgstAmount, 0);
    assert.equal(capturedUpdateData.igstAmount, 180);
    assert.equal(capturedUpdateData.grandTotal, 1180);

    const lineUpdates = capturedUpdateData.lineItems?.update;
    assert.equal(lineUpdates?.length, 1);
    assert.deepEqual(lineUpdates[0], {
      where: { id: "line-10" },
      data: {
        taxableAmount: 1000,
        cgst: 0,
        sgst: 0,
        igst: 180,
        lineTotal: 1180,
      },
    });
  });

  it("Case C (update): updates existing linked catalog Product unitPrice and purchasePrice in place without creating a new Product", async () => {
    const productUpdates: Array<{ where: unknown; data: unknown }> = [];
    let productCreateCalled = false;

    const existingQuote = {
      id: "quote-3",
      quoteNo: "QT-2026-0003",
      customerId: "cust-1",
      branchId: "branch-1",
      status: "DRAFT",
      gstEnabled: true,
      gstMode: "CGST_SGST",
      isInterState: false,
      placeOfSupply: "Maharashtra",
      showDiscount: false,
      showUom: true,
      subtotal: 1000,
      discountAmount: 0,
      taxableAmount: 1000,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      grandTotal: 1180,
      lineItems: [
        {
          id: "line-20",
          sortOrder: 0,
          productId: "prod-1",
          description: "Widget",
          quantity: 1,
          unitPrice: 1000,
          purchasePrice: 600,
          discountPercent: 0,
          gstRate: 18,
          uom: "No.",
          taxableAmount: 1000,
          cgst: 90,
          sgst: 90,
          igst: 0,
          lineTotal: 1180,
        },
      ],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingQuote as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null);
    stubMethod(prisma.quotationSettings, "findUnique", async () => defaultSettings as any);
    stubMethod(prisma.customer, "findFirst", async () => defaultCustomer as any);
    stubMethod(prisma.customer, "findUnique", async () => defaultCustomer as any);
    stubMethod(prisma.branch, "findFirst", async () => defaultBranch as any);
    stubMethod(prisma.branch, "findUnique", async () => defaultBranch as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.product, "findMany", async () => [
      {
        id: "prod-1",
        name: "Widget",
        isActive: true,
        isDeleted: false,
        deletedAt: null,
        unitPrice: 1000,
        purchasePrice: 600,
      },
    ] as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-4" }) as any);

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        quotationLineItem: {
          deleteMany: async () => ({ count: 1 }),
        },
        quotation: {
          updateMany: async () => ({ count: 1 }),
          update: async ({ data }: { data: Record<string, any> }) => ({
            id: "quote-3",
            ...data,
            lineItems: [],
          }),
        },
        product: {
          findMany: async () => [
            {
              id: "prod-1",
              name: "Widget",
              purchasePrice: 600,
              unitPrice: 1000,
            },
          ],
          update: async (args: { where: unknown; data: unknown }) => {
            productUpdates.push(args);
            return args;
          },
          create: async () => {
            productCreateCalled = true;
            throw new Error("product.create must not be called");
          },
        },
      };
      return fn(tx);
    });

    await quotationService.update(
      "quote-3",
      {
        lineItems: [
          {
            productId: "prod-1",
            description: "Widget",
            quantity: 1,
            unitPrice: 1200,
            purchasePrice: 700,
            discountPercent: 0,
            gstRate: 18,
            uom: "No.",
          },
        ],
      } as any,
      actor as any,
    );

    assert.equal(productCreateCalled, false);
    assert.deepEqual(productUpdates, [
      {
        where: { id: "prod-1" },
        data: { purchasePrice: 700, unitPrice: 1200 },
      },
    ]);
  });

  it("rejects buyback edits with 409 when a DRAFT quotation already has a QuotationBuybackAllocation", async () => {
    const existingQuote = {
      id: "quote-allocated",
      quoteNumber: "Q-ALLOC-1",
      revisionNumber: 0,
      status: "DRAFT",
      customerId: "cust-1",
      branchId: "branch-1",
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      showDiscount: true,
      gstInclusive: false,
      issueDate: new Date("2026-01-01"),
      validUntil: new Date("2026-01-15"),
      currency: "INR",
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      taxTotal: 180,
      grandTotal: 1180,
      buybackTotal: 200,
      netPayableTotal: 980,
      termsAndConditions: null,
      notes: null,
      internalNotes: null,
      isDeleted: false,
      lineItems: [
        {
          id: "line-1",
          sortOrder: 0,
          productId: "prod-1",
          description: "Widget",
          hsnSac: null,
          quantity: 1,
          unitPrice: 1000,
          purchasePrice: 600,
          discountPercent: 0,
          gstRate: 18,
          uom: "No.",
          lineSubtotal: 1000,
          discountAmount: 0,
          taxableAmount: 1000,
          cgstAmount: 90,
          sgstAmount: 90,
          igstAmount: 0,
          lineTotal: 1180,
        },
      ],
      buybacks: [{ id: "bb-1", description: "Old laptop", quantity: 1, unitPrice: 200, totalAmount: 200 }],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingQuote as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null as any);
    stubMethod(prisma.quotationSettings, "findUnique", async () => defaultSettings as any);
    stubMethod(prisma.customer, "findFirst", async () => defaultCustomer as any);
    stubMethod(prisma.branch, "findFirst", async () => defaultBranch as any);
    stubMethod(prisma.branch, "findUnique", async () => defaultBranch as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        quotationBuybackAllocation: {
          findUnique: async ({ where }: { where: { quotationId: string } }) =>
            where.quotationId === "quote-allocated" ? { id: "alloc-1" } : null,
        },
      };
      return fn(tx);
    });

    await assert.rejects(
      () =>
        quotationService.update(
          "quote-allocated",
          {
            buybacks: [{ description: "Updated laptop", quantity: 1, unitPrice: 300 }],
          } as any,
          actor as any,
        ),
      (err: any) => err?.statusCode === 409 && /Customer PO/i.test(err?.message),
    );
  });

  it("allows buyback edits on an unallocated child revision DRAFT quotation", async () => {
    const existingChildQuote = {
      id: "quote-child-rev",
      quoteNumber: "Q-ALLOC-1",
      revisionNumber: 1,
      revisedFromId: "quote-allocated",
      status: "DRAFT",
      customerId: "cust-1",
      branchId: "branch-1",
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      showDiscount: true,
      gstInclusive: false,
      issueDate: new Date("2026-01-01"),
      validUntil: new Date("2026-01-15"),
      currency: "INR",
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      taxTotal: 180,
      grandTotal: 1180,
      buybackTotal: 200,
      netPayableTotal: 980,
      termsAndConditions: null,
      notes: null,
      internalNotes: null,
      isDeleted: false,
      lineItems: [
        {
          id: "line-1",
          sortOrder: 0,
          productId: "prod-1",
          description: "Widget",
          hsnSac: null,
          quantity: 1,
          unitPrice: 1000,
          purchasePrice: 600,
          discountPercent: 0,
          gstRate: 18,
          uom: "No.",
          lineSubtotal: 1000,
          discountAmount: 0,
          taxableAmount: 1000,
          cgstAmount: 90,
          sgstAmount: 90,
          igstAmount: 0,
          lineTotal: 1180,
        },
      ],
      buybacks: [{ id: "bb-1", description: "Old laptop", quantity: 1, unitPrice: 200, totalAmount: 200 }],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingChildQuote as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null as any);
    stubMethod(prisma.quotationSettings, "findUnique", async () => defaultSettings as any);
    stubMethod(prisma.customer, "findFirst", async () => defaultCustomer as any);
    stubMethod(prisma.branch, "findFirst", async () => defaultBranch as any);
    stubMethod(prisma.branch, "findUnique", async () => defaultBranch as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "user-1",
      name: "Test Admin",
      email: "admin@example.com",
      phone: "9999999999",
      role: "SUPER_ADMIN",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-5" }) as any);

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        quotationBuybackAllocation: {
          findUnique: async () => null,
        },
        quotation: {
          update: async ({ data }: { data: Record<string, any> }) => ({
            id: "quote-child-rev",
            ...data,
            lineItems: existingChildQuote.lineItems,
            buybacks: [{ id: "bb-2", description: "Updated laptop", quantity: 1, unitPrice: 300, totalAmount: 300 }],
          }),
        },
      };
      return fn(tx);
    });

    const updated = await quotationService.update(
      "quote-child-rev",
      {
        buybacks: [{ description: "Updated laptop", quantity: 1, totalCost: 300 }],
      } as any,
      actor as any,
    );

    assert.equal(updated.id, "quote-child-rev");
    assert.equal(Number((updated as any).buybackTotal), 300);
  });

  it("allows buyback edits (update existing + add new) on an unallocated COMPLETED quotation and persists corrected totals", async () => {
    const existingCompletedQuote = {
      id: "quote-completed-bb",
      quoteNumber: "QUO-0028",
      status: "COMPLETED",
      customerId: "cust-1",
      branchId: "branch-1",
      placeOfSupply: "Maharashtra",
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      showSkuHsn: false,
      showUom: false,
      showDiscount: false,
      gstEnabled: false,
      companyGstState: "Maharashtra",
      companyGstin: null,
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      taxTotal: 0,
      grandTotal: 1000,
      buybackTotal: 200,
      payableAmount: 800,
      issueDate: new Date("2026-04-01T00:00:00.000Z"),
      validUntil: new Date("2026-04-15T00:00:00.000Z"),
      referenceNo: null,
      currency: "INR",
      salespersonUserId: null,
      billingAddressLine1: null,
      billingAddressLine2: null,
      billingCity: null,
      billingState: null,
      billingPincode: null,
      shippingAddressLine1: null,
      shippingAddressLine2: null,
      shippingCity: null,
      shippingState: null,
      shippingPincode: null,
      notes: null,
      termsAndConditions: null,
      lineItems: [
        {
          id: "li-1",
          productId: null,
          description: "Item A",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          gstRate: 0,
          taxableAmount: 1000,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          lineTotal: 1000,
          sortOrder: 0,
        },
      ],
      buybacks: [{ id: "bb-1", productName: "Old laptop", quantity: 1, totalCost: 200 }],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingCompletedQuote as any);
    stubMethod(prisma.branch, "findFirst", async () => ({ id: "branch-1", isActive: true }) as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null);
    stubMethod(prisma.customer, "findFirst", async () => ({
      id: "cust-1",
      state: "Maharashtra",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-completed-1" }) as any);
    stubMethod(prisma.user, "findUnique", async () => ({ phone: null, email: "admin@example.com" }) as any);
    stubMethod(prisma.quotationSettings, "findUnique", async () => ({ companyGstState: "Maharashtra", gstin: null }) as any);

    let capturedUpdateData: Record<string, any> | null = null;
    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        quotationBuybackAllocation: {
          findUnique: async () => null,
        },
        quotation: {
          update: async ({ data }: { data: Record<string, any> }) => {
            capturedUpdateData = data;
            return {
              id: "quote-completed-bb",
              ...data,
              lineItems: existingCompletedQuote.lineItems,
              buybacks: [
                { id: "bb-1", productName: "Updated laptop", quantity: 1, totalCost: 300 },
                { id: "bb-2", productName: "Old monitor", quantity: 1, totalCost: 150 },
              ],
            };
          },
        },
      };
      return fn(tx);
    });

    const updated = await quotationService.update(
      "quote-completed-bb",
      {
        buybacks: [
          { productName: "Updated laptop", quantity: 1, totalCost: 300 },
          { productName: "Old monitor", quantity: 1, totalCost: 150 },
        ],
      } as any,
      actor as any,
    );

    assert.equal(updated.id, "quote-completed-bb");
    assert.equal(Number((updated as any).buybackTotal), 450);
    assert.equal(Number((updated as any).payableAmount), 550);
    assert.equal(capturedUpdateData?.buybacks?.create?.length, 2);
  });

  it("allows buyback-only edits on SENT quotations and persists buybackTotal/payableAmount", async () => {
    const existingSentQuote = {
      id: "quote-sent-bb",
      quoteNumber: "QUO-SENT-BB",
      status: "SENT",
      customerId: "cust-1",
      branchId: "branch-1",
      placeOfSupply: "Maharashtra",
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      showSkuHsn: false,
      showUom: false,
      showDiscount: false,
      gstEnabled: false,
      companyGstState: "Maharashtra",
      companyGstin: null,
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      taxTotal: 0,
      grandTotal: 1000,
      buybackTotal: 200,
      payableAmount: 800,
      issueDate: new Date("2026-04-01T00:00:00.000Z"),
      validUntil: new Date("2026-04-15T00:00:00.000Z"),
      lineItems: [
        {
          id: "li-1",
          productId: null,
          description: "Item A",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          gstRate: 0,
          taxableAmount: 1000,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          lineTotal: 1000,
          sortOrder: 0,
        },
      ],
      buybacks: [{ id: "bb-1", productName: "Old laptop", quantity: 1, totalCost: 200 }],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingSentQuote as any);
    stubMethod(prisma.branch, "findFirst", async () => ({ id: "branch-1", isActive: true }) as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null);
    stubMethod(prisma.customer, "findFirst", async () => ({
      id: "cust-1",
      state: "Maharashtra",
    }) as any);
    stubMethod(prisma.auditLog, "create", async () => ({ id: "audit-sent-1" }) as any);
    stubMethod(prisma.user, "findUnique", async () => ({ phone: null, email: "admin@example.com" }) as any);
    stubMethod(prisma.quotationSettings, "findUnique", async () => ({ companyGstState: "Maharashtra", gstin: null }) as any);

    let capturedUpdateData: Record<string, any> | null = null;
    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        $executeRaw: async () => 0,
        quotationVersion: {
          findFirst: async () => null,
          create: async (args: any) => args.data,
        },
        quotationBuybackAllocation: {
          findUnique: async () => null,
        },
        quotation: {
          update: async ({ data }: { data: Record<string, any> }) => {
            capturedUpdateData = data;
            return {
              id: "quote-sent-bb",
              ...data,
              lineItems: existingSentQuote.lineItems,
              buybacks: [
                { id: "bb-1", productName: "Updated laptop", quantity: 1, totalCost: 300 },
                { id: "bb-2", productName: "Old monitor", quantity: 1, totalCost: 150 },
              ],
            };
          },
        },
      };
      return fn(tx);
    });

    const updated = await quotationService.update(
      "quote-sent-bb",
      {
        buybacks: [
          { productName: "Updated laptop", quantity: 1, totalCost: 300 },
          { productName: "Old monitor", quantity: 1, totalCost: 150 },
        ],
      } as any,
      actor as any,
    );

    assert.equal(updated.id, "quote-sent-bb");
    assert.equal(Number((updated as any).buybackTotal), 450);
    assert.equal(Number((updated as any).payableAmount), 550);
    assert.equal(capturedUpdateData?.buybacks?.create?.length, 2);
  });

  it("blocks buyback edits with 409 on SENT quotations when already allocated to a Customer PO", async () => {
    const existingSentQuote = {
      id: "quote-sent-alloc",
      quoteNumber: "QUO-SENT-ALLOC",
      status: "SENT",
      customerId: "cust-1",
      branchId: "branch-1",
      placeOfSupply: "Maharashtra",
      pricingMode: "PER_LINE",
      combinedProductTotal: null,
      showSkuHsn: false,
      showUom: false,
      showDiscount: false,
      gstEnabled: false,
      companyGstState: "Maharashtra",
      companyGstin: null,
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      taxTotal: 0,
      grandTotal: 1000,
      buybackTotal: 200,
      payableAmount: 800,
      issueDate: new Date("2026-04-01T00:00:00.000Z"),
      validUntil: new Date("2026-04-15T00:00:00.000Z"),
      lineItems: [
        {
          id: "li-1",
          productId: null,
          description: "Item A",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          gstRate: 0,
          taxableAmount: 1000,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          lineTotal: 1000,
          sortOrder: 0,
        },
      ],
      buybacks: [{ id: "bb-1", productName: "Old laptop", quantity: 1, totalCost: 200 }],
    };

    stubMethod(prisma.quotation, "findFirst", async () => existingSentQuote as any);
    stubMethod(prisma.branch, "findFirst", async () => ({ id: "branch-1", isActive: true }) as any);
    stubMethod(prisma.quotationApproval, "findFirst", async () => null);
    stubMethod(prisma.customer, "findFirst", async () => ({
      id: "cust-1",
      state: "Maharashtra",
    }) as any);
    stubMethod(prisma.user, "findUnique", async () => ({ phone: null, email: "admin@example.com" }) as any);
    stubMethod(prisma.quotationSettings, "findUnique", async () => ({ companyGstState: "Maharashtra", gstin: null }) as any);
    stubMethod(prisma, "$transaction", async (fn: any) =>
      fn({
        quotationBuybackAllocation: {
          findUnique: async () => ({ id: "alloc-1" }),
        },
      }),
    );

    await assert.rejects(
      () =>
        quotationService.update(
          "quote-sent-alloc",
          {
            buybacks: [{ productName: "Updated laptop", quantity: 1, totalCost: 300 }],
          } as any,
          actor as any,
        ),
      (err: any) => err?.statusCode === 409 && /allocated/i.test(err?.message ?? ""),
    );
  });

  it("rejects buyback edits with 400 on APPROVED quotations", async () => {
    for (const status of ["APPROVED"] as const) {
      const existingQuote = {
        id: `quote-${status.toLowerCase()}`,
        quoteNumber: `QUO-${status}`,
        status,
        customerId: "cust-1",
        branchId: "branch-1",
        placeOfSupply: "Maharashtra",
        pricingMode: "PER_LINE",
        combinedProductTotal: null,
        showSkuHsn: false,
        showUom: false,
        showDiscount: false,
        gstEnabled: false,
        companyGstState: "Maharashtra",
        companyGstin: null,
        subtotal: 1000,
        discountTotal: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        taxTotal: 0,
        grandTotal: 1000,
        buybackTotal: 200,
        payableAmount: 800,
        issueDate: new Date("2026-04-01T00:00:00.000Z"),
        validUntil: new Date("2026-04-15T00:00:00.000Z"),
        lineItems: [
          {
            id: "li-1",
            productId: null,
            description: "Item A",
            quantity: 1,
            unitPrice: 1000,
            discountPercent: 0,
            gstRate: 0,
            taxableAmount: 1000,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            lineTotal: 1000,
            sortOrder: 0,
          },
        ],
        buybacks: [{ id: "bb-1", productName: "Old laptop", quantity: 1, totalCost: 200 }],
      };

      stubMethod(prisma.quotation, "findFirst", async () => existingQuote as any);
      stubMethod(prisma.branch, "findFirst", async () => ({ id: "branch-1", isActive: true }) as any);
      stubMethod(prisma.quotationApproval, "findFirst", async () => null);
      stubMethod(prisma.customer, "findFirst", async () => ({
        id: "cust-1",
        state: "Maharashtra",
      }) as any);
      stubMethod(prisma.quotationSettings, "findUnique", async () => ({ companyGstState: "Maharashtra", gstin: null }) as any);
      stubMethod(prisma.user, "findUnique", async () => ({ phone: null, email: "admin@example.com" }) as any);
      stubMethod(prisma, "$transaction", async (fn: any) => fn({}));

      await assert.rejects(
        () =>
          quotationService.update(
            existingQuote.id,
            {
              buybacks: [{ productName: "Updated laptop", quantity: 1, totalCost: 300 }],
            } as any,
            actor as any,
          ),
        (err: any) => err?.statusCode === 400 && /DRAFT, COMPLETED, or SENT/i.test(err?.message ?? ""),
      );
    }
  });
});
