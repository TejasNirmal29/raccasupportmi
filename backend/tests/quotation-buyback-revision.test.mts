import assert from "node:assert/strict";
import test from "node:test";
import { CustomerPoStatus, Role } from "@prisma/client.ts";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const { prisma } = await import("@/lib/prisma.mts");
const {
  default: customerPoService,
  resolveRootQuotationId,
} = await import("@modules/customer-pos/service.mts");

const adminActor = {
  id: "cm_admin_1",
  email: "admin@test.local",
  role: Role.SUPER_ADMIN,
  branchId: "cm_branch_1",
  isSystemAdmin: true,
};

test("resolveRootQuotationId walks revisedFromId chain to root", async () => {
  const quotes = new Map<string, { id: string; revisedFromId: string | null }>([
    ["q_root", { id: "q_root", revisedFromId: null }],
    ["q_rev1", { id: "q_rev1", revisedFromId: "q_root" }],
    ["q_rev2", { id: "q_rev2", revisedFromId: "q_rev1" }],
  ]);
  const tx = {
    quotation: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        quotes.get(where.id) ?? null,
    },
  };

  assert.equal(await resolveRootQuotationId(tx, "q_root"), "q_root");
  assert.equal(await resolveRootQuotationId(tx, "q_rev1"), "q_root");
  assert.equal(await resolveRootQuotationId(tx, "q_rev2"), "q_root");
});

test("customerPoService.update rejects modifying or removing an already allocated buyback", { skip: "Buyback allocation removed from Customer POs" }, async (t) => {
  const origTx = prisma.$transaction;
  const origFindFirst = prisma.customerPurchaseOrder.findFirst;
  const origBranchFind = prisma.branch.findFirst;

  t.after(() => {
    (prisma as any).$transaction = origTx;
    (prisma.customerPurchaseOrder as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFind;
  });

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });

  const existingPo = {
    id: "cm_po_1",
    poNumber: "PO-001",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    quotationId: "cm_q_1",
    buybackCredit: 2000,
    invoiceTotalSnapshot: 10000,
    payableAmountSnapshot: 8000,
    receivedDate: new Date("2026-12-21"),
    status: CustomerPoStatus.LINKED,
    filePath: null,
    fileName: null,
    notes: null,
    isDeleted: false,
    lines: [],
    buybackAllocation: {
      id: "cm_alloc_1",
      quotationId: "cm_q_1",
      rootQuotationId: "cm_q_1",
      customerPoId: "cm_po_1",
      allocatedAmount: 2000,
    },
  };

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });
  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    homeBranchId: "cm_branch_1",
    companyName: "Acme",
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => existingPo;
  (prisma as any).$transaction = async (fn: any) =>
    fn({
      $queryRaw: async () => [{ id: "cm_po_1" }],
      customerPurchaseOrder: {
        findFirst: async () => existingPo,
        findUnique: async () => existingPo,
      },
      deliveryChallan: { count: async () => 0 },
    });

  await assert.rejects(
    () =>
      customerPoService.update(
        "cm_po_1",
        { applyBuybackCredit: false },
        adminActor as any,
      ),
    (err: any) =>
      err?.statusCode === 409 &&
      String(err?.message).includes("Revise PO"),
  );
});

test("concurrent allocation across parent and child quote IDs yields one winner via rootQuotationId", { skip: "Buyback allocation removed from Customer POs" }, async (t) => {
  const origTx = prisma.$transaction;
  const origCustFind = prisma.customer.findFirst;
  const origQuoteFind = prisma.quotation.findFirst;
  const origPoFind = prisma.customerPurchaseOrder.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origQuoteLineFind = prisma.quotationLineItem.findMany;

  t.after(() => {
    (prisma as any).$transaction = origTx;
    (prisma.customer as any).findFirst = origCustFind;
    (prisma.quotation as any).findFirst = origQuoteFind;
    (prisma.customerPurchaseOrder as any).findFirst = origPoFind;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma.quotationLineItem as any).findMany = origQuoteLineFind;
  });

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });

  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    branchId: "cm_branch_1",
  });
  (prisma.quotation as any).findFirst = async ({ where }: any) => ({
    id: where.id,
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    status: "SENT",
    grandTotal: 10000,
    buybackTotal: 2000,
    payableAmount: 8000,
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => null;
  (prisma.quotationLineItem as any).findMany = async () => [];

  const allocatedRoots = new Set<string>();
  let seq = 0;

  (prisma as any).$transaction = async (fn: any) =>
    fn({
      quotation: {
        findFirst: async ({ where }: any) => ({
          id: where.id,
          grandTotal: 10000,
          buybackTotal: 2000,
          payableAmount: 8000,
        }),
        findUnique: async ({ where }: any) =>
          where.id === "cm_q_child"
            ? { id: "cm_q_child", revisedFromId: "cm_q_parent" }
            : { id: "cm_q_parent", revisedFromId: null },
      },
      customerPurchaseOrder: {
        create: async ({ data }: any) => ({
          id: `cm_po_${++seq}`,
          ...data,
          customer: { id: "cm_cust_1", name: "Acme", phone: null },
          branch: { id: "cm_branch_1", name: "Main", code: "MAIN" },
          quotation: null,
          buybackAllocation: null,
          createdByUser: null,
          createdByTech: null,
          lines: [],
        }),
      },
      quotationBuybackAllocation: {
        create: async ({ data }: any) => {
          if (allocatedRoots.has(data.rootQuotationId)) {
            const err: any = new Error("Unique constraint failed");
            err.code = "P2002";
            err.meta = { target: ["rootQuotationId"] };
            throw err;
          }
          allocatedRoots.add(data.rootQuotationId);
          return { id: "cm_alloc_1", ...data };
        },
      },
    });

  const results = await Promise.allSettled([
    customerPoService.create(
      {
        poNumber: "PO-PARENT",
        customerId: "cm_cust_1",
        branchId: "cm_branch_1",
        quotationId: "cm_q_parent",
        applyBuybackCredit: true,
        receivedDate: new Date("2026-12-21"),
      } as any,
      adminActor as any,
    ),
    customerPoService.create(
      {
        poNumber: "PO-CHILD",
        customerId: "cm_cust_1",
        branchId: "cm_branch_1",
        quotationId: "cm_q_child",
        applyBuybackCredit: true,
        receivedDate: new Date("2026-12-21"),
      } as any,
      adminActor as any,
    ),
  ]);

  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal((rejected[0] as PromiseRejectedResult).reason?.statusCode, 409);
});

test("customerPoService.revise archives predecessor, transfers allocation, and records audit without inventory changes", { skip: "Buyback allocation removed from Customer POs" }, async (t) => {
  const origTx = prisma.$transaction;
  const origPoFind = prisma.customerPurchaseOrder.findFirst;
  const origQuoteFind = prisma.quotation.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origCustFind = prisma.customer.findFirst;

  t.after(() => {
    (prisma as any).$transaction = origTx;
    (prisma.customerPurchaseOrder as any).findFirst = origPoFind;
    (prisma.quotation as any).findFirst = origQuoteFind;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma.customer as any).findFirst = origCustFind;
  });

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });

  const existingPo = {
    id: "cm_po_old",
    poNumber: "PO-100",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    quotationId: "cm_q_parent",
    buybackCredit: 2000,
    invoiceTotalSnapshot: 10000,
    payableAmountSnapshot: 8000,
    receivedDate: new Date("2026-12-21"),
    status: CustomerPoStatus.LINKED,
    filePath: null,
    fileName: null,
    notes: "Original",
    isDeleted: false,
    lines: [
      {
        id: "cm_line_1",
        productId: "cm_prod_1",
        description: "Laptop",
        sku: "LAP-1",
        uom: "PCS",
        hsnSac: "8471",
        orderedQty: 1,
      },
    ],
    buybackAllocation: {
      id: "cm_alloc_1",
      quotationId: "cm_q_parent",
      rootQuotationId: "cm_q_parent",
      customerPoId: "cm_po_old",
      allocatedAmount: 2000,
    },
  };

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });
  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    homeBranchId: "cm_branch_1",
    companyName: "Acme",
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => existingPo;
  (prisma.quotation as any).findFirst = async () => ({
    id: "cm_q_child",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    status: "SENT",
  });

  let archivedOld = false;
  let transferredAlloc: any = null;
  let auditLogged: any = null;

  (prisma as any).$transaction = async (fn: any) =>
    fn({
      $queryRaw: async () => [{ id: "cm_po_old" }],
      quotation: {
        findFirst: async () => ({
          id: "cm_q_child",
          grandTotal: 12000,
          buybackTotal: 3000,
          payableAmount: 9000,
        }),
        findUnique: async () => ({
          id: "cm_q_child",
          revisedFromId: "cm_q_parent",
        }),
      },
      customerPurchaseOrder: {
        findFirst: async ({ where }: any) => {
          if (where?.id === "cm_po_old") return existingPo;
          return null;
        },
        update: async ({ where, data }: any) => {
          if (where.id === "cm_po_old" && data.status === CustomerPoStatus.ARCHIVED) {
            archivedOld = true;
          }
          return existingPo;
        },
        create: async ({ data }: any) => ({
          id: "cm_po_new",
          ...data,
          customer: { id: "cm_cust_1", name: "Acme", phone: null },
          branch: { id: "cm_branch_1", name: "Main", code: "MAIN" },
          quotation: null,
          buybackAllocation: null,
          createdByUser: null,
          createdByTech: null,
          lines: [],
        }),
      },
      quotationBuybackAllocation: {
        update: async ({ data }: any) => {
          transferredAlloc = data;
          return { id: "cm_alloc_1", ...data };
        },
      },
      auditLog: {
        create: async ({ data }: any) => {
          auditLogged = data;
          return data;
        },
      },
    });

  const revised = await customerPoService.revise(
    "cm_po_old",
    { quotationId: "cm_q_child" },
    adminActor as any,
    "127.0.0.1",
  );

  assert.equal(archivedOld, true);
  assert.equal(revised.id, "cm_po_new");
  assert.equal(revised.buybackCredit, 3000);
  assert.equal(transferredAlloc?.customerPoId, "cm_po_new");
  assert.equal(transferredAlloc?.quotationId, "cm_q_child");
  assert.equal(transferredAlloc?.rootQuotationId, "cm_q_parent");
  assert.equal(auditLogged?.detail?.event, "CUSTOMER_PO_REVISED");
  assert.equal(auditLogged?.detail?.revisedFromId, "cm_po_old");
});

test("customerPoService.revise rejects unauthorized branch access", async (t) => {
  const origPoFind = prisma.customerPurchaseOrder.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origTechBranchFind = prisma.technicianBranch.findMany;
  t.after(() => {
    (prisma.customerPurchaseOrder as any).findFirst = origPoFind;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma.technicianBranch as any).findMany = origTechBranchFind;
  });

  (prisma.technicianBranch as any).findMany = async () => [
    { branchId: "cm_branch_1" },
  ];

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_other",
    name: "Other",
    code: "OTHER",
    isDefault: false,
    isActive: true,
  });

  (prisma.customerPurchaseOrder as any).findFirst = async () => ({
    id: "cm_po_old",
    customerId: "cm_cust_1",
    branchId: "cm_branch_other",
    isDeleted: false,
    lines: [],
    buybackAllocation: null,
  });

  const scopedActor = {
    id: "cm_tech_1",
    email: "tech@test.local",
    role: Role.TECHNICIAN,
    branchId: "cm_branch_1",
    isSystemAdmin: false,
    branchIds: ["cm_branch_1"],
  };

  await assert.rejects(
    () => customerPoService.revise("cm_po_old", {}, scopedActor as any),
    (err: any) => err?.statusCode === 403,
  );
});

test("customerPoService.revise generates unique -REV-N PO number from root and skips collisions", async (t) => {
  const origPoFind = prisma.customerPurchaseOrder.findFirst;
  const origCustomerFind = prisma.customer.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  t.after(() => {
    (prisma.customerPurchaseOrder as any).findFirst = origPoFind;
    (prisma.customer as any).findFirst = origCustomerFind;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma as any).$transaction = origTx;
  });

  const existingPo = {
    id: "cm_po_rev1",
    poNumber: "PO-100-REV-1",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    quotationId: null,
    status: CustomerPoStatus.RECEIVED,
    receivedDate: new Date(),
    filePath: null,
    fileName: null,
    notes: null,
    isDeleted: false,
    lines: [],
    buybackAllocation: null,
  };

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });
  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    homeBranchId: "cm_branch_1",
    companyName: "Acme",
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => existingPo;

  (prisma as any).$transaction = async (fn: any) =>
    fn({
      $queryRaw: async () => [{ id: "cm_po_rev1" }],
      customerPurchaseOrder: {
        findFirst: async ({ where }: any) => {
          if (where?.id === "cm_po_rev1") return existingPo;
          if (where?.poNumber === "PO-100-REV-1") return { id: "cm_po_rev1" };
          return null;
        },
        update: async () => existingPo,
        create: async ({ data }: any) => ({
          id: "cm_po_rev2",
          ...data,
          customer: { id: "cm_cust_1", name: "Acme", phone: null },
          branch: { id: "cm_branch_1", name: "Main", code: "MAIN" },
          quotation: null,
          buybackAllocation: null,
          createdByUser: null,
          createdByTech: null,
          lines: [],
        }),
      },
      auditLog: { create: async ({ data }: any) => data },
    });

  const revised = await customerPoService.revise(
    "cm_po_rev1",
    {},
    adminActor as any,
  );
  assert.equal(revised.poNumber, "PO-100-REV-2");
});

test("customerPoService.revise rejects explicit conflicting poNumber with 409", async (t) => {
  const origPoFind = prisma.customerPurchaseOrder.findFirst;
  const origCustomerFind = prisma.customer.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  t.after(() => {
    (prisma.customerPurchaseOrder as any).findFirst = origPoFind;
    (prisma.customer as any).findFirst = origCustomerFind;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma as any).$transaction = origTx;
  });

  const existingPo = {
    id: "cm_po_old",
    poNumber: "PO-100",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    quotationId: null,
    status: CustomerPoStatus.RECEIVED,
    receivedDate: new Date(),
    filePath: null,
    fileName: null,
    notes: null,
    isDeleted: false,
    lines: [],
    buybackAllocation: null,
  };

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });
  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    homeBranchId: "cm_branch_1",
    companyName: "Acme",
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => existingPo;

  (prisma as any).$transaction = async (fn: any) =>
    fn({
      $queryRaw: async () => [{ id: "cm_po_old" }],
      customerPurchaseOrder: {
        findFirst: async ({ where }: any) => {
          if (where?.id === "cm_po_old") return existingPo;
          if (where?.poNumber === "PO-TAKEN") return { id: "cm_po_other" };
          return null;
        },
      },
    });

  await assert.rejects(
    () =>
      customerPoService.revise(
        "cm_po_old",
        { poNumber: "PO-TAKEN" },
        adminActor as any,
      ),
    (err: any) => err?.statusCode === 409,
  );
});

test("customerPoService.revise rejects concurrent same-predecessor revision with 409", async (t) => {
  const origPoFind = prisma.customerPurchaseOrder.findFirst;
  const origCustomerFind = prisma.customer.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  t.after(() => {
    (prisma.customerPurchaseOrder as any).findFirst = origPoFind;
    (prisma.customer as any).findFirst = origCustomerFind;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma as any).$transaction = origTx;
  });

  let status: CustomerPoStatus = CustomerPoStatus.RECEIVED;
  let hasChild = false;
  let lockChain = Promise.resolve();

  const snapshot = () => ({
    id: "cm_po_old",
    poNumber: "PO-100",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    quotationId: null,
    status,
    receivedDate: new Date(),
    filePath: null,
    fileName: null,
    notes: null,
    isDeleted: false,
    lines: [],
    buybackAllocation: null,
  });

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });
  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    homeBranchId: "cm_branch_1",
    companyName: "Acme",
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => snapshot();

  (prisma as any).$transaction = async (fn: any) => {
    const prev = lockChain;
    let release!: () => void;
    lockChain = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    try {
      return await fn({
        $queryRaw: async () => [{ id: "cm_po_old" }],
        customerPurchaseOrder: {
          findFirst: async ({ where }: any) => {
            if (where?.id === "cm_po_old") return snapshot();
            if (where?.revisedFromId === "cm_po_old") {
              return hasChild ? { id: "cm_po_new" } : null;
            }
            return null;
          },
          update: async ({ where, data }: any) => {
            if (where.id === "cm_po_old" && data.status === CustomerPoStatus.ARCHIVED) {
              status = CustomerPoStatus.ARCHIVED;
            }
            return snapshot();
          },
          create: async ({ data }: any) => {
            hasChild = true;
            return {
              id: "cm_po_new",
              ...data,
              customer: { id: "cm_cust_1", name: "Acme", phone: null },
              branch: { id: "cm_branch_1", name: "Main", code: "MAIN" },
              quotation: null,
              buybackAllocation: null,
              createdByUser: null,
              createdByTech: null,
              lines: [],
            };
          },
        },
        auditLog: { create: async ({ data }: any) => data },
      });
    } finally {
      release();
    }
  };

  const results = await Promise.allSettled([
    customerPoService.revise("cm_po_old", {}, adminActor as any),
    customerPoService.revise("cm_po_old", {}, adminActor as any),
  ]);

  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal((rejected[0].reason as any)?.statusCode, 409);
});

test("customerPoService.update maps P2002 on rootQuotationId to 409 conflict", { skip: "Buyback allocation removed from Customer POs" }, async (t) => {
  const origTx = prisma.$transaction;
  const origFindFirst = prisma.customerPurchaseOrder.findFirst;
  const origBranchFind = prisma.branch.findFirst;
  const origCustomerFind = prisma.customer.findFirst;
  const origQuotationFind = prisma.quotation.findFirst;

  t.after(() => {
    (prisma as any).$transaction = origTx;
    (prisma.customerPurchaseOrder as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFind;
    (prisma.customer as any).findFirst = origCustomerFind;
    (prisma.quotation as any).findFirst = origQuotationFind;
  });

  const existingPo = {
    id: "cm_po_1",
    poNumber: "PO-001",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    quotationId: "cm_q_rev",
    buybackCredit: 0,
    invoiceTotalSnapshot: 10000,
    payableAmountSnapshot: 10000,
    receivedDate: new Date("2026-12-21"),
    status: CustomerPoStatus.LINKED,
    filePath: null,
    fileName: null,
    notes: null,
    isDeleted: false,
    lines: [],
    buybackAllocation: null,
  };

  (prisma.branch as any).findFirst = async () => ({
    id: "cm_branch_1",
    name: "Main",
    code: "MAIN",
    isDefault: true,
    isActive: true,
  });
  (prisma.customer as any).findFirst = async () => ({
    id: "cm_cust_1",
    homeBranchId: "cm_branch_1",
    companyName: "Acme",
  });
  (prisma.customerPurchaseOrder as any).findFirst = async () => existingPo;
  (prisma.quotation as any).findFirst = async () => ({
    id: "cm_q_rev",
    isDeleted: false,
    status: "APPROVED",
    customerId: "cm_cust_1",
    branchId: "cm_branch_1",
    buybackEnabled: true,
    buybackAmount: 2000,
    totalAmount: 10000,
  });

  (prisma as any).$transaction = async (fn: any) =>
    fn({
      $queryRaw: async () => [{ id: "cm_po_1" }],
      customerPurchaseOrder: {
        findFirst: async () => existingPo,
        findUnique: async () => existingPo,
      },
      deliveryChallan: { count: async () => 0 },
      quotation: {
        findFirst: async () => ({
          id: "cm_q_rev",
          revisedFromId: "cm_q_root",
          buybackTotal: 2000,
          grandTotal: 10000,
          payableAmount: 8000,
        }),
        findUnique: async ({ where }: any) => {
          if (where.id === "cm_q_rev") return { id: "cm_q_rev", revisedFromId: "cm_q_root" };
          if (where.id === "cm_q_root") return { id: "cm_q_root", revisedFromId: null };
          return null;
        },
      },
      quotationBuybackAllocation: {
        create: async () => {
          const err: any = new Error("Unique constraint failed on the fields: (`rootQuotationId`)");
          err.code = "P2002";
          err.meta = { target: ["rootQuotationId"] };
          throw err;
        },
      },
    });

  await assert.rejects(
    () =>
      customerPoService.update(
        "cm_po_1",
        { applyBuybackCredit: true },
        adminActor as any,
      ),
    (err: any) =>
      err?.statusCode === 409 &&
      err?.message ===
        "Buyback credit for this quotation has already been allocated to another Customer PO",
  );
});
