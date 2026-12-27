import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DeliveryChallanStatus, QuotationStatus } from "@prisma/client.ts";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const { prisma } = await import("@/lib/prisma.mts");
const { BASE_DIR } = await import("@/middlewares/upload.mts");
const { default: deliveryChallanService } = await import(
  "@/modules/delivery-challans/service.mts"
);
const { POD_DIR } = await import("@/modules/delivery-challans/pod-upload.mts");
const { default: quotationWorkflowService } = await import(
  "@/modules/quotations/workflow.service.mts"
);
const { default: AuditService } = await import("@utils/audit.service.mts");

const adminActor = {
  id: "user_admin_1",
  email: "admin@example.com",
  name: "Admin",
  role: "SUPER_ADMIN",
  isSystemAdmin: true,
  branchId: "branch_1",
  permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:edit"],
} as any;

test("DISPATCHED dcNo-only update locks challan and rejects case-insensitive duplicate inside tx", async () => {
  const origBranchFindFirst = prisma.branch.findFirst;
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origTransaction = prisma.$transaction;

  const existingRow = {
    id: "dc_1",
    dcNo: "DC-001",
    branchId: "branch_1",
    status: DeliveryChallanStatus.DISPATCHED,
    isDeleted: false,
    items: [],
    podDocuments: [],
    customer: { id: "cust_1", name: "Cust" },
    branch: { id: "branch_1", name: "Main", code: "M" },
    createdByUser: null,
    createdByTech: null,
    dispatchedByUser: null,
    customerPo: null,
    ticket: null,
    warrantyRecord: null,
  };

  let lockCalled = false;
  let insensitiveChecked = false;

  (prisma.deliveryChallan as any).findFirst = async () => existingRow;
  (prisma as any).$transaction = async (fn: (tx: any) => Promise<any>) => {
    const tx = {
      $executeRaw: async () => {
        assert.equal(lockCalled, true);
        return 0;
      },
      $queryRaw: async () => {
        lockCalled = true;
        return [
          {
            id: "dc_1",
            dcNo: "DC-001",
            branchId: "branch_1",
            status: DeliveryChallanStatus.DISPATCHED,
            podReceivedAt: null,
            podFilePath: null,
            podFileName: null,
          },
        ];
      },
      deliveryChallan: {
        findFirst: async (args: any) => {
          if (args.where.id === "dc_1") return existingRow;
          assert.equal(args.where.dcNo.mode, "insensitive");
          insensitiveChecked = true;
          return { id: "dc_other" };
        },
      },
    };
    return fn(tx);
  };

  try {
    await assert.rejects(
      () => deliveryChallanService.update("dc_1", { dcNo: "dc-002" }, adminActor),
      (err: any) => err?.statusCode === 409,
    );
    assert.equal(lockCalled, true);
    assert.equal(insensitiveChecked, true);
  } finally {
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma as any).$transaction = origTransaction;
  }
});

test("receivePod uses locked full row instead of stale existing snapshot", async () => {
  const origBranchFindFirst = prisma.branch.findFirst;
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origTransaction = prisma.$transaction;

  const staleReceivedAt = null;
  const lockedReceivedAt = new Date("2026-01-01T10:00:00.000Z");

  const existingRow = {
    id: "dc_2",
    dcNo: "DC-OLD",
    branchId: "branch_1",
    status: DeliveryChallanStatus.DISPATCHED,
    isDeleted: false,
    podReceivedAt: staleReceivedAt,
    podFilePath: null,
    podFileName: null,
    items: [],
    podDocuments: [],
    customer: { id: "cust_1", name: "Cust" },
    branch: { id: "branch_1", name: "Main", code: "M" },
    createdByUser: null,
    createdByTech: null,
    dispatchedByUser: null,
    customerPo: null,
    ticket: null,
    warrantyRecord: null,
  };

  const filename = `test-pod-${Date.now()}.pdf`;
  const abs = path.join(POD_DIR, filename);
  fs.mkdirSync(POD_DIR, { recursive: true });
  fs.writeFileSync(abs, "%PDF-1.4\ntest\n");
  const relPath = path.relative(BASE_DIR, abs).split(path.sep).join("/");

  let updatedData: any = null;
  let auditDetail: any = null;

  (prisma.deliveryChallan as any).findFirst = async () => existingRow;
  (prisma as any).$transaction = async (fn: (tx: any) => Promise<any>) => {
    const tx = {
      $queryRaw: async () => [
        {
          id: "dc_2",
          dcNo: "DC-LOCKED",
          branchId: "branch_1",
          status: DeliveryChallanStatus.DISPATCHED,
          podReceivedAt: lockedReceivedAt,
          podFilePath: "uploads/dc-pods/first.pdf",
          podFileName: "first.pdf",
        },
      ],
      deliveryChallanPodDocument: {
        count: async () => 1,
        createMany: async () => ({ count: 1 }),
      },
      deliveryChallan: {
        findFirst: async () => ({
          ...existingRow,
          dcNo: "DC-LOCKED",
          podReceivedAt: lockedReceivedAt,
          podFilePath: "uploads/dc-pods/first.pdf",
          podFileName: "first.pdf",
        }),
        updateMany: async (args: any) => {
          updatedData = args.data;
          return { count: 1 };
        },
      },
      auditLog: {
        create: async (args: any) => {
          auditDetail = args.data.detail;
          return {};
        },
      },
    };
    return fn(tx);
  };

  try {
    await deliveryChallanService.receivePod(
      "dc_2",
      [{ path: relPath, name: "second.pdf" }],
      adminActor,
    );
    assert.equal(updatedData.podReceivedAt.getTime(), lockedReceivedAt.getTime());
    assert.equal(updatedData.podFilePath, undefined);
    assert.equal(updatedData.podFileName, undefined);
    assert.equal(auditDetail.dcNo, "DC-LOCKED");
    assert.equal(auditDetail.receivedAt, lockedReceivedAt.toISOString());
  } finally {
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma as any).$transaction = origTransaction;
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  }
});

test("getOrCreateSettings uses atomic upsert", async () => {
  const origUpsert = prisma.deliveryChallanSettings.upsert;
  let upsertCalled = false;

  (prisma.deliveryChallanSettings as any).upsert = async (args: any) => {
    upsertCalled = true;
    assert.equal(args.where.id, "default");
    return {
      id: "default",
      companyName: null,
      companyAddress: null,
      companyPhone: null,
      companyEmail: null,
      companyGstin: null,
      defaultRemark: null,
      defaultAddWarranty: false,
      defaultUom: "No.",
      defaultTransportMode: null,
      acknowledgmentText: "Ack",
      defaultSignatoryName: null,
      defaultSignatoryImagePath: null,
      letterheadPath: null,
    };
  };

  try {
    const res = await deliveryChallanService.getOrCreateSettings();
    assert.equal(upsertCalled, true);
    assert.equal(res.acknowledgmentText, "Ack");
  } finally {
    (prisma.deliveryChallanSettings as any).upsert = origUpsert;
  }
});

test("autoExpireQuotations logs audits only after transaction commits", async () => {
  const origTransaction = prisma.$transaction;
  const origAuditLog = AuditService.log;

  let insideTx = false;
  let auditCalledInsideTx = false;
  let auditCount = 0;

  (prisma as any).$transaction = async (fn: (tx: any) => Promise<any>) => {
    insideTx = true;
    const tx = {
      $queryRaw: async () => [{ acquired: true }],
      quotation: {
        findMany: async () => [
          { id: "q_1", status: QuotationStatus.SENT, quoteNo: "QT-001" },
        ],
        update: async () => ({}),
      },
      quotationApproval: { updateMany: async () => ({ count: 0 }) },
      quotationStatusHistory: { create: async () => ({}) },
    };
    try {
      return await fn(tx);
    } finally {
      insideTx = false;
    }
  };

  AuditService.log = async () => {
    if (insideTx) auditCalledInsideTx = true;
    auditCount += 1;
  };

  try {
    const count = await quotationWorkflowService.autoExpireQuotations();
    assert.equal(count, 1);
    assert.equal(auditCalledInsideTx, false);
    assert.equal(auditCount, 1);
  } finally {
    (prisma as any).$transaction = origTransaction;
    AuditService.log = origAuditLog;
  }
});

test("deleteAttachment deletes DB record before unlinking file", async () => {
  const origQuotationFindFirst = prisma.quotation.findFirst;
  const origFindFirst = prisma.quotationAttachment.findFirst;
  const origDelete = prisma.quotationAttachment.delete;
  const origUnlinkSync = fs.unlinkSync;
  const origExistsSync = fs.existsSync;

  let unlinkCalled = false;

  (prisma.quotation as any).findFirst = async () => ({ id: "q_1", quoteNo: "Q-1" });
  (prisma.quotationAttachment as any).findFirst = async () => ({
    id: "att_1",
    quotationId: "q_1",
    filePath: "uploads/quotations/test.pdf",
    fileName: "test.pdf",
  });
  (prisma.quotationAttachment as any).delete = async () => {
    throw new Error("DB delete failed");
  };
  (fs as any).existsSync = () => true;
  (fs as any).unlinkSync = () => {
    unlinkCalled = true;
  };

  try {
    await assert.rejects(
      () =>
        quotationWorkflowService.deleteAttachment("q_1", "att_1", {
          id: "u_1",
          name: "Admin",
          role: "SUPER_ADMIN",
        } as any, "USER" as any),
      /DB delete failed/,
    );
    assert.equal(unlinkCalled, false);
  } finally {
    (prisma.quotation as any).findFirst = origQuotationFindFirst;
    (prisma.quotationAttachment as any).findFirst = origFindFirst;
    (prisma.quotationAttachment as any).delete = origDelete;
    (fs as any).unlinkSync = origUnlinkSync;
    (fs as any).existsSync = origExistsSync;
  }
});
