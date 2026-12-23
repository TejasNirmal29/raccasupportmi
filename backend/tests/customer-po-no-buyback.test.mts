import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let CreateCustomerPoDto: typeof import("../src/modules/customer-pos/dto.mts")["CreateCustomerPoDto"];
let UpdateCustomerPoDto: typeof import("../src/modules/customer-pos/dto.mts")["UpdateCustomerPoDto"];
let ReviseCustomerPoDto: typeof import("../src/modules/customer-pos/dto.mts")["ReviseCustomerPoDto"];
let customerPoService: typeof import("../src/modules/customer-pos/service.mts")["default"];
let prisma: typeof import("../src/lib/prisma.mts")["prisma"];
let customerPoInclude: typeof import("../src/modules/customer-pos/repository.mts")["customerPoInclude"];
let mapCustomerPo: typeof import("../src/modules/customer-pos/repository.mts")["mapCustomerPo"];

before(async () => {
  ({
    CreateCustomerPoDto,
    UpdateCustomerPoDto,
    ReviseCustomerPoDto,
  } = await import("../src/modules/customer-pos/dto.mts"));
  ({ default: customerPoService } = await import(
    "../src/modules/customer-pos/service.mts"
  ));
  ({ prisma } = await import("../src/lib/prisma.mts"));
  ({ customerPoInclude, mapCustomerPo } = await import(
    "../src/modules/customer-pos/repository.mts"
  ));
});

describe("Customer POs do not allocate or modify quotation buyback credit", () => {
  it("does not load or expose quotation buyback data in Customer PO responses", () => {
    assert.equal("buybackAllocation" in customerPoInclude, false);
    assert.deepEqual(Object.keys(customerPoInclude.quotation.select), [
      "id",
      "quoteNo",
      "grandTotal",
    ]);

    const mapped = mapCustomerPo({
      id: "po-1",
      poNumber: "PO-1",
      customerId: "customer-1",
      branchId: "branch-1",
      quotationId: "quote-1",
      buybackCredit: "20.00",
      invoiceTotalSnapshot: "100.00",
      payableAmountSnapshot: "80.00",
      receivedDate: new Date("2026-01-01"),
      status: "LINKED",
      filePath: null,
      fileName: null,
      notes: null,
      createdByUserId: null,
      createdByTechId: null,
      isDeleted: false,
      deletedAt: null,
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
      customer: { id: "customer-1", companyName: "Acme" },
      branch: { id: "branch-1", name: "Main", code: "MAIN" },
      quotation: { id: "quote-1", quoteNo: "QUO-1", grandTotal: "100.00" },
      lines: [],
    } as Parameters<typeof mapCustomerPo>[0]);

    assert.equal("buybackCredit" in mapped, false);
    assert.equal("buybackAllocation" in mapped, false);
    assert.equal("invoiceTotalSnapshot" in mapped, false);
    assert.equal("payableAmountSnapshot" in mapped, false);
    assert.deepEqual(mapped.quotation, {
      id: "quote-1",
      quoteNo: "QUO-1",
      grandTotal: 100,
    });
  });

  it("DTOs safely strip legacy applyBuybackCredit fields", () => {
    const createParsed = CreateCustomerPoDto.parse({
      poNumber: "PO-100",
      customerId: "ckx1234567890123456789012",
      quotationId: "ckx1234567890123456789013",
      applyBuybackCredit: true,
      receivedDate: "2026-01-01",
    });
    assert.equal("applyBuybackCredit" in createParsed, false);

    const updateParsed = UpdateCustomerPoDto.parse({
      applyBuybackCredit: false,
      notes: "updated",
    });
    assert.equal("applyBuybackCredit" in updateParsed, false);

    const reviseParsed = ReviseCustomerPoDto.parse({
      applyBuybackCredit: true,
      notes: "revised",
    });
    assert.equal("applyBuybackCredit" in reviseParsed, false);
  });

  it("create() sets buybackCredit to 0 and never creates a quotationBuybackAllocation", async () => {
    const origTransaction = prisma.$transaction;
    const origBranchFindFirst = prisma.branch.findFirst;
    const origCustomerFindFirst = prisma.customer.findFirst;
    const origQuotationFindFirst = prisma.quotation.findFirst;
    const origQuotationLineFindMany = prisma.quotationLineItem.findMany;
    const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;

    let createdData: Record<string, unknown> | null = null;
    let allocationTouched = false;

    (prisma.branch as unknown as { findFirst: unknown }).findFirst = async () => ({
      id: "branch-1",
      isActive: true,
    });
    (prisma.customer as unknown as { findFirst: unknown }).findFirst = async () => ({
      id: "ckx1234567890123456789012",
      branchId: "branch-1",
    });
    (prisma.quotation as unknown as { findFirst: unknown }).findFirst = async () => ({
      id: "ckx1234567890123456789013",
      customerId: "ckx1234567890123456789012",
      branchId: "branch-1",
      createdByTechId: null,
      status: "APPROVED",
    });
    (prisma.quotationLineItem as unknown as { findMany: unknown }).findMany =
      async () => [];
    (prisma.customerPurchaseOrder as unknown as { findFirst: unknown }).findFirst =
      async () => null;

    (prisma as unknown as { $transaction: unknown }).$transaction = async (
      fn: (tx: unknown) => Promise<unknown>,
    ) => {
      const tx = {
        quotation: {
          findFirst: async () => ({
            id: "ckx1234567890123456789013",
            grandTotal: "10000.00",
          }),
        },
        customerPurchaseOrder: {
          create: async (args: { data: Record<string, unknown> }) => {
            createdData = args.data;
            return {
              id: "po-1",
              ...args.data,
              lines: [],
              customer: { id: "ckx1234567890123456789012", name: "Test" },
              branch: { id: "branch-1", name: "Main" },
              quotation: null,
              buybackAllocation: null,
              createdByUser: null,
              createdByTech: null,
            };
          },
        },
        quotationBuybackAllocation: {
          create: async () => {
            allocationTouched = true;
          },
          update: async () => {
            allocationTouched = true;
          },
          deleteMany: async () => {
            allocationTouched = true;
          },
        },
      };
      return fn(tx);
    };

    try {
      await customerPoService.create(
        {
          poNumber: "PO-NO-BB-1",
          customerId: "ckx1234567890123456789012",
          branchId: "branch-1",
          quotationId: "ckx1234567890123456789013",
          receivedDate: new Date("2026-01-01"),
        },
        { id: "admin-1", role: "SUPER_ADMIN", isSystemAdmin: true, branchIds: ["branch-1"] },
        null,
        true,
      );

      assert.equal(allocationTouched, false);
      assert.ok(createdData);
      assert.equal(createdData["buybackCredit"], 0);
      assert.equal(createdData["invoiceTotalSnapshot"], "10000.00");
      assert.equal(createdData["payableAmountSnapshot"], "10000.00");
    } finally {
      prisma.$transaction = origTransaction;
      prisma.branch.findFirst = origBranchFindFirst;
      prisma.customer.findFirst = origCustomerFindFirst;
      prisma.quotation.findFirst = origQuotationFindFirst;
      prisma.quotationLineItem.findMany = origQuotationLineFindMany;
      prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
    }
  });

  it("create() P2002 quotationId conflict reports Customer PO conflict without buyback wording", async () => {
    const origTransaction = prisma.$transaction;
    const origBranchFindFirst = prisma.branch.findFirst;
    const origCustomerFindFirst = prisma.customer.findFirst;
    const origQuotationFindFirst = prisma.quotation.findFirst;
    const origQuotationLineFindMany = prisma.quotationLineItem.findMany;
    const origPoFindFirst = prisma.customerPurchaseOrder.findFirst;

    (prisma.branch as unknown as { findFirst: unknown }).findFirst = async () => ({
      id: "branch-1",
      isActive: true,
    });
    (prisma.customer as unknown as { findFirst: unknown }).findFirst = async () => ({
      id: "ckx1234567890123456789012",
      branchId: "branch-1",
    });
    (prisma.quotation as unknown as { findFirst: unknown }).findFirst = async () => ({
      id: "ckx1234567890123456789013",
      customerId: "ckx1234567890123456789012",
      branchId: "branch-1",
      createdByTechId: null,
      status: "APPROVED",
    });
    (prisma.quotationLineItem as unknown as { findMany: unknown }).findMany =
      async () => [];
    (prisma.customerPurchaseOrder as unknown as { findFirst: unknown }).findFirst =
      async () => null;

    (prisma as unknown as { $transaction: unknown }).$transaction = async () => {
      throw Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
        meta: { target: ["quotationId"] },
      });
    };

    try {
      await assert.rejects(
        () =>
          customerPoService.create(
            {
              poNumber: "PO-NO-BB-2",
              customerId: "ckx1234567890123456789012",
              branchId: "branch-1",
              quotationId: "ckx1234567890123456789013",
              receivedDate: new Date("2026-01-01"),
            },
            { id: "admin-1", role: "SUPER_ADMIN", isSystemAdmin: true, branchIds: ["branch-1"] },
            null,
            true,
          ),
        (err: unknown) => {
          const e = err as { statusCode?: number; message?: string };
          assert.equal(e.statusCode, 409);
          assert.match(e.message ?? "", /Customer PO for this quotation/i);
          assert.doesNotMatch(e.message ?? "", /buyback|allocated/i);
          return true;
        },
      );
    } finally {
      prisma.$transaction = origTransaction;
      prisma.branch.findFirst = origBranchFindFirst;
      prisma.customer.findFirst = origCustomerFindFirst;
      prisma.quotation.findFirst = origQuotationFindFirst;
      prisma.quotationLineItem.findMany = origQuotationLineFindMany;
      prisma.customerPurchaseOrder.findFirst = origPoFindFirst;
    }
  });
});
