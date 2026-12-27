import test from "node:test";
import assert from "node:assert/strict";
import { DeliveryChallanStatus } from "@prisma/client.ts";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const { prisma } = await import("@/lib/prisma.mts");
const { default: deliveryChallanService } = await import(
  "@/modules/delivery-challans/service.mts"
);

const adminActor = {
  id: "user_admin_1",
  email: "admin@example.com",
  name: "Admin",
  role: "SUPER_ADMIN",
  isSystemAdmin: true,
  branchId: "branch_1",
  permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:edit"],
} as any;

const branchUserActor = {
  id: "user_branch_1",
  email: "branch1@example.com",
  name: "Branch User",
  role: "SUPER_ADMIN",
  isSystemAdmin: false,
  branchId: "branch_1",
  permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:edit"],
} as any;

function makeDraftDc(overrides: Record<string, any> = {}) {
  return {
    id: "dc_1",
    dcNo: "DC-001",
    status: DeliveryChallanStatus.DRAFT,
    branchId: "branch_1",
    customerId: "cust_1",
    customerPoId: null,
    customerPoNumber: null,
    customerPoDate: null,
    challanDate: new Date("2026-12-17T00:00:00.000Z"),
    transportMode: null,
    addWarranty: false,
    totalAmount: null,
    notes: null,
    signatoryMode: "DEFAULT",
    signatoryName: null,
    shippingName: null,
    shippingPhone: null,
    shippingAddress: null,
    shippingCity: null,
    shippingState: null,
    shippingPincode: null,
    isDeleted: false,
    lineItems: [],
    customer: { id: "cust_1", name: "Acme", email: null, phone: null },
    branch: { id: "branch_1", name: "Branch 1", code: "B1" },
    ...overrides,
  };
}

test("draft DC branchId can be updated when no PO or serial conflict", async () => {
  const origEnsure = deliveryChallanService.ensureExists;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origFindFirstDc = prisma.deliveryChallan.findFirst;
  const origTransaction = prisma.$transaction;

  let updatedData: any = null;
  const draft = makeDraftDc();

  deliveryChallanService.ensureExists = async () => draft as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch_1",
    isActive: true,
    isDeleted: false,
  })) as any;
  prisma.deliveryChallan.findFirst = (async () => null) as any;
  prisma.$transaction = (async (fn: any) => {
    const tx = {
      $executeRaw: async () => 0,
      $queryRaw: async () => [{ id: "dc_1", status: DeliveryChallanStatus.DRAFT }],
      deliveryChallan: {
        findFirst: async ({ where }: any) => where.dcNo ? null : draft,
        findUnique: async () => draft,
        update: async (args: any) => {
          updatedData = args.data;
          return { ...draft, ...args.data };
        },
      },
    };
    return fn(tx);
  }) as any;

  try {
    const res = await deliveryChallanService.update(
      "dc_1",
      { branchId: "branch_2" },
      adminActor,
    );
    assert.equal(updatedData.branchId, "branch_2");
    assert.equal(res.branchId, "branch_2");
  } finally {
    deliveryChallanService.ensureExists = origEnsure;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.deliveryChallan.findFirst = origFindFirstDc;
    prisma.$transaction = origTransaction;
  }
});

test("dispatched DC rejects branchId update", async () => {
  const origEnsure = deliveryChallanService.ensureExists;
  const origBranchFindFirst = prisma.branch.findFirst;
  deliveryChallanService.ensureExists = async () =>
    makeDraftDc({ status: DeliveryChallanStatus.DISPATCHED }) as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch_1",
    isActive: true,
    isDeleted: false,
  })) as any;

  try {
    await assert.rejects(
      () =>
        deliveryChallanService.update(
          "dc_1",
          { branchId: "branch_2", dcNo: "DC-001" },
          adminActor,
        ),
      (err: any) => {
        assert.equal(err.statusCode, 422);
        assert.match(err.message, /Only the DC number can be changed/i);
        return true;
      },
    );
  } finally {
    deliveryChallanService.ensureExists = origEnsure;
    prisma.branch.findFirst = origBranchFindFirst;
  }
});

test("draft DC rejects branchId update when actor lacks target branch membership", async () => {
  const origEnsure = deliveryChallanService.ensureExists;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origUserFindUnique = prisma.user.findUnique;
  const origUserBranchFindMany = prisma.userBranch.findMany;

  deliveryChallanService.ensureExists = async () => makeDraftDc() as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch_1",
    isActive: true,
    isDeleted: false,
  })) as any;
  prisma.user.findUnique = (async () => ({
    isSystemAdmin: false,
    canViewAllBranches: false,
  })) as any;
  prisma.userBranch.findMany = (async () => [{ branchId: "branch_1" }]) as any;

  try {
    await assert.rejects(
      () =>
        deliveryChallanService.update(
          "dc_1",
          { branchId: "branch_2" },
          branchUserActor,
        ),
      (err: any) => {
        assert.equal(err.statusCode, 403);
        return true;
      },
    );
  } finally {
    deliveryChallanService.ensureExists = origEnsure;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.user.findUnique = origUserFindUnique;
    prisma.userBranch.findMany = origUserBranchFindMany;
  }
});

test("draft DC with existing inventory serial from old branch rejects branchId change", async () => {
  const origEnsure = deliveryChallanService.ensureExists;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origFindFirstDc = prisma.deliveryChallan.findFirst;
  const origSerialFindMany = prisma.inventoryItemSerial.findMany;

  deliveryChallanService.ensureExists = async () =>
    makeDraftDc({
      lineItems: [
        {
          id: "line_1",
          productId: "prod_1",
          quantity: 1,
          serials: [{ id: "s_1", inventorySerialId: "inv_ser_1", serialNumber: "SN-1" }],
        },
      ],
    }) as any;
  prisma.branch.findFirst = (async ({ where }: any) => ({
    id: where?.id ?? "branch_1",
    isActive: true,
    isDeleted: false,
  })) as any;
  prisma.deliveryChallan.findFirst = (async () => null) as any;
  prisma.inventoryItemSerial.findMany = (async () => [
    { id: "inv_ser_1", branchId: "branch_1", serialNumber: "SN-1" },
  ]) as any;

  try {
    await assert.rejects(
      () =>
        deliveryChallanService.update(
          "dc_1",
          { branchId: "branch_2" },
          adminActor,
        ),
      (err: any) => {
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /belongs to another branch/i);
        return true;
      },
    );
  } finally {
    deliveryChallanService.ensureExists = origEnsure;
    prisma.branch.findFirst = origBranchFindFirst;
    prisma.deliveryChallan.findFirst = origFindFirstDc;
    prisma.inventoryItemSerial.findMany = origSerialFindMany;
  }
});


const { validateCustomerPoFulfillment } = await import(
  "@/modules/delivery-challans/service.mts"
);

test("validateCustomerPoFulfillment accepts linked PO delivery from another branch", async () => {
  const mockDb = {
    customerPurchaseOrder: {
      findFirst: async () => ({
        id: "po_1",
        customerId: "cust_1",
        branchId: "branch_1",
      }),
    },
    customerPurchaseOrderLine: {
      findMany: async () => [
        {
          id: "po_line_1",
          productId: "prod_1",
          orderedQty: 5,
          description: "Widget",
        },
      ],
    },
    deliveryChallanLineItem: {
      groupBy: async () => [
        {
          customerPoLineId: "po_line_1",
          _sum: { quantity: 2 },
        },
      ],
    },
  } as any;

  await assert.doesNotReject(() =>
    validateCustomerPoFulfillment(mockDb, {
      customerPoId: "po_1",
      customerId: "cust_1",
      branchId: "branch_2",
      lines: [{ customerPoLineId: "po_line_1", productId: "prod_1", quantity: 3 }],
    }),
  );
});

test("validateCustomerPoFulfillment rejects customer mismatch", async () => {
  const mockDb = {
    customerPurchaseOrder: {
      findFirst: async () => ({
        id: "po_1",
        customerId: "cust_1",
        branchId: "branch_1",
      }),
    },
  } as any;

  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(mockDb, {
        customerPoId: "po_1",
        customerId: "cust_other",
        branchId: "branch_2",
        lines: [{ customerPoLineId: "po_line_1", productId: "prod_1", quantity: 1 }],
      }),
    (err: any) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /does not match the selected customer/i);
      return true;
    },
  );
});

test("validateCustomerPoFulfillment rejects over-quantity across linked DCs", async () => {
  const mockDb = {
    customerPurchaseOrder: {
      findFirst: async () => ({
        id: "po_1",
        customerId: "cust_1",
        branchId: "branch_1",
      }),
    },
    customerPurchaseOrderLine: {
      findMany: async () => [
        {
          id: "po_line_1",
          productId: "prod_1",
          orderedQty: 5,
          description: "Widget",
        },
      ],
    },
    deliveryChallanLineItem: {
      groupBy: async () => [
        {
          customerPoLineId: "po_line_1",
          _sum: { quantity: 4 },
        },
      ],
    },
  } as any;

  await assert.rejects(
    () =>
      validateCustomerPoFulfillment(mockDb, {
        customerPoId: "po_1",
        customerId: "cust_1",
        branchId: "branch_2",
        lines: [{ customerPoLineId: "po_line_1", productId: "prod_1", quantity: 2 }],
      }),
    (err: any) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /exceeds remaining Customer PO quantity/i);
      return true;
    },
  );
});

test("dispatch on PO-linked draft DC denies actor without CUSTOMER_POS:view", async () => {
  const origEnsure = deliveryChallanService.ensureExists;
  const origTransaction = prisma.$transaction;
  const origUserFindUnique = prisma.user.findUnique;

  const linkedDraft = makeDraftDc({
    customerPoId: "po_1",
    lineItems: [{ id: "line_1", customerPoLineId: "pol_1", productId: "prod_1", quantity: 1, serials: [] }],
  });

  prisma.user.findUnique = (async () => ({
    id: "user_branch_1",
    isSystemAdmin: false,
    isActive: true,
    isDeleted: false,
    role: { permissions: [{ module: "DELIVERY_CHALLANS", canView: true, canCreate: true, canEdit: true, canDelete: false }] },
  })) as any;
  deliveryChallanService.ensureExists = async () => linkedDraft as any;
  prisma.$transaction = (async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: "dc_1", status: DeliveryChallanStatus.DRAFT }],
      deliveryChallan: {
        findFirst: async () => linkedDraft,
        findUnique: async () => linkedDraft,
      },
    };
    return fn(tx);
  }) as any;

  try {
    await assert.rejects(
      () => deliveryChallanService.dispatch("dc_1", branchUserActor, {} as any, []),
      (err: any) => err.statusCode === 403 && /Customer POs/i.test(err.message),
    );
  } finally {
    deliveryChallanService.ensureExists = origEnsure;
    prisma.$transaction = origTransaction;
    prisma.user.findUnique = origUserFindUnique;
  }
});
