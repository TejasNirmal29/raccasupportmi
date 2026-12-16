import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DeliveryChallanStatus } from "@prisma/client.ts";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const { prisma } = await import("@/lib/prisma.mts");
const { BASE_DIR } = await import("@/middlewares/upload.mts");
const { default: deliveryChallanService } = await import("@/modules/delivery-challans/service.mts");
const { POD_DIR } = await import("@/modules/delivery-challans/pod-upload.mts");
const { mapDeliveryChallan } = await import("@/modules/delivery-challans/repository.mts");

const adminActor = {
  id: "user_admin_1",
  email: "admin@example.com",
  name: "Admin",
  role: "SUPER_ADMIN",
  isSystemAdmin: true,
  branchId: "branch_1",
  permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:edit", "DELIVERY_CHALLANS:approve"],
} as any;

const branchUserActor = {
  id: "user_branch_2",
  email: "branch2@example.com",
  name: "Branch User",
  role: "SUPER_ADMIN",
  isSystemAdmin: false,
  branchId: "branch_2",
  permissions: ["DELIVERY_CHALLANS:view", "DELIVERY_CHALLANS:edit"],
} as any;

function makeTempPodFile(name: string): { path: string; name: string; abs: string } {
  const filename = `test-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`;
  const abs = path.join(POD_DIR, filename);
  fs.writeFileSync(abs, "%PDF-1.4\ntest\n");
  return {
    path: path.relative(BASE_DIR, abs).split(path.sep).join("/"),
    name,
    abs,
  };
}

function makeDraftChallan(overrides: Record<string, unknown> = {}) {
  return {
    id: "dc_1",
    dcNo: "DC-2026-0001",
    branchId: "branch_1",
    customerId: "cust_1",
    status: DeliveryChallanStatus.DRAFT,
    challanDate: new Date("2026-12-16T00:00:00.000Z"),
    customerPoId: null,
    addWarranty: false,
    dispatchedAt: null,
    dispatchDate: null,
    courierCompany: null,
    courierOtherName: null,
    selfCompanyName: null,
    selfPersonName: null,
    docketNumber: null,
    trackingLink: null,
    podDueDate: null,
    podStatus: null,
    podReceivedAt: null,
    podFilePath: null,
    podFileName: null,
    podDocuments: [],
    lineItems: [],
    isDeleted: false,
    ...overrides,
  };
}

test("mapDeliveryChallan surfaces podDocuments metadata without server filePath", () => {
  const createdAt = new Date("2026-12-16T10:00:00.000Z");
  const mapped = mapDeliveryChallan(
    makeDraftChallan({
      podFilePath: "delivery-challans/pod/secret.pdf",
      podFileName: "signed.pdf",
      podDocuments: [
        {
          id: "doc_1",
          fileName: "signed.pdf",
          filePath: "delivery-challans/pod/secret.pdf",
          createdAt,
        },
      ],
    }),
  );

  assert.equal(mapped.podFilePath, null);
  assert.deepEqual(mapped.podDocuments, [
    { id: "doc_1", name: "signed.pdf", createdAt },
  ]);
  assert.equal("filePath" in (mapped.podDocuments?.[0] as any), false);
});

test("dispatch with 0 POD files sets PENDING and 3-day podDueDate", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  let capturedUpdateData: any = null;

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
  });

  const draft = makeDraftChallan();
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => draft;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: draft.id }],
      deliveryChallan: {
        findFirst: async () => draft,
        updateMany: async ({ data }: any) => {
          capturedUpdateData = data;
          return { count: 1 };
        },
      },
      deliveryChallanPodDocument: {
        createMany: async () => {
          throw new Error("Should not create POD documents when 0 files uploaded");
        },
      },
      auditLog: { create: async () => ({}) },
    };
    return fn(tx);
  };

  await deliveryChallanService.dispatch(draft.id, adminActor, {
    dispatchDate: "2026-12-16",
    courierCompany: "SELF",
    selfPersonName: "Ravi",
  });

  assert.equal(capturedUpdateData.podStatus, "PENDING");
  assert.equal(capturedUpdateData.podReceivedAt, null);
  assert.equal(
    capturedUpdateData.podDueDate.toISOString(),
    "2026-12-19T00:00:00.000Z",
  );
});

test("dispatch with 1 and 5 POD files closes POD with podDueDate null", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
  });

  for (const count of [1, 5]) {
    const files = Array.from({ length: count }, (_, i) => makeTempPodFile(`pod-${i + 1}.pdf`));
    t.after(() => {
      for (const f of files) {
        if (fs.existsSync(f.abs)) fs.unlinkSync(f.abs);
      }
    });

    let capturedUpdateData: any = null;
    let createdDocs: any[] = [];
    const draft = makeDraftChallan();
    (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
    (prisma.deliveryChallan as any).findFirst = async () => draft;
    (prisma as any).$transaction = async (fn: any) => {
      const tx = {
        $queryRaw: async () => [{ id: draft.id }],
        deliveryChallan: {
          findFirst: async () => draft,
          updateMany: async ({ data }: any) => {
            capturedUpdateData = data;
            return { count: 1 };
          },
        },
        deliveryChallanPodDocument: {
          createMany: async ({ data }: any) => {
            createdDocs = data;
            return { count: data.length };
          },
        },
        auditLog: { create: async () => ({}) },
      };
      return fn(tx);
    };

    await deliveryChallanService.dispatch(
      draft.id,
      adminActor,
      {
        dispatchDate: "2026-12-16",
        courierCompany: "SELF",
        selfPersonName: "Ravi",
      },
      files.map((f) => ({ path: f.path, name: f.name })),
    );

    assert.equal(capturedUpdateData.podStatus, "RECEIVED");
    assert.equal(capturedUpdateData.podDueDate, null);
    assert.ok(capturedUpdateData.podReceivedAt instanceof Date);
    assert.equal(capturedUpdateData.podFileName, "pod-1.pdf");
    assert.equal(capturedUpdateData.podFilePath, files[0].path);
    assert.equal(createdDocs.length, count);
  }
});

test("dispatch with 6 POD files rejects and cleans up uploaded files", async () => {
  const files = Array.from({ length: 6 }, (_, i) => makeTempPodFile(`pod-${i + 1}.pdf`));
  await assert.rejects(
    () =>
      deliveryChallanService.dispatch(
        "dc_1",
        adminActor,
        {
          dispatchDate: "2026-12-16",
          courierCompany: "SELF",
          selfPersonName: "Ravi",
        },
        files.map((f) => ({ path: f.path, name: f.name })),
      ),
    (err: any) => err?.statusCode === 400,
  );
  for (const f of files) {
    assert.equal(fs.existsSync(f.abs), false);
  }
});

test("idempotent duplicate dispatch does not create duplicate PODs or deduct stock twice", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
  });

  const dispatched = makeDraftChallan({ status: DeliveryChallanStatus.DISPATCHED });
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dispatched;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dispatched.id }],
      deliveryChallan: {
        findFirst: async () => dispatched,
        updateMany: async () => {
          throw new Error("Should not update already dispatched challan");
        },
      },
      deliveryChallanPodDocument: {
        createMany: async () => {
          throw new Error("Should not create duplicate PODs on retry");
        },
      },
    };
    return fn(tx);
  };

  await deliveryChallanService.dispatch(
    dispatched.id,
    adminActor,
    {
      dispatchDate: "2026-12-16",
      courierCompany: "SELF",
      selfPersonName: "Ravi",
    },
    [],
  );
});

test("receivePod rejects 6th document after dispatch and cleans up uploaded file", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
  });

  const file = makeTempPodFile("sixth.pdf");
  const dispatched = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    podStatus: "RECEIVED",
    podFileName: "pod-1.pdf",
  });
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dispatched;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dispatched.id }],
      deliveryChallan: {
        findFirst: async () => dispatched,
      },
      deliveryChallanPodDocument: {
        count: async () => 5,
      },
    };
    return fn(tx);
  };

  await assert.rejects(
    () => deliveryChallanService.receivePod(dispatched.id, [{ path: file.path, name: file.name }], adminActor),
    (err: any) => err?.statusCode === 400,
  );
  assert.equal(fs.existsSync(file.abs), false);
});

test("getPodDocumentFile enforces branch scope", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origUserFindUnique = prisma.user.findUnique;
  const origUserBranchFindMany = prisma.userBranch.findMany;
  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma.user as any).findUnique = origUserFindUnique;
    (prisma.userBranch as any).findMany = origUserBranchFindMany;
  });

  (prisma.user as any).findUnique = async () => ({ canViewAllBranches: false });
  (prisma.userBranch as any).findMany = async () => [{ branchId: "branch_2" }];
  (prisma.branch as any).findFirst = async ({ where }: any) => ({
    id: where?.id ?? "branch_2",
    isActive: true,
  });
  (prisma.deliveryChallan as any).findFirst = async ({ where }: any) => {
    if (where.branchId === "branch_2") return null;
    return makeDraftChallan({ status: DeliveryChallanStatus.DISPATCHED });
  };

  await assert.rejects(
    () => deliveryChallanService.getPodDocumentFile("dc_1", "doc_1", branchUserActor),
    (err: any) => err?.statusCode === 403,
  );
});

test("dispatch on already-dispatched DC with new POD files fails with 409, cleans up files, and avoids duplicate stock/POD", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file = makeTempPodFile("extra-pod.pdf");

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file.abs)) fs.unlinkSync(file.abs);
  });

  const dispatched = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    dispatchedAt: new Date("2026-12-16T09:00:00.000Z"),
  });
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dispatched;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dispatched.id }],
      deliveryChallan: {
        findFirst: async () => dispatched,
        updateMany: async () => {
          throw new Error("Should not update DC on already-dispatched 409");
        },
      },
      deliveryChallanPodDocument: {
        createMany: async () => {
          throw new Error("Should not create POD documents on already-dispatched 409");
        },
      },
      inventoryBranchStock: {
        updateMany: async () => {
          throw new Error("Should not decrement stock on already-dispatched 409");
        },
      },
    };
    return fn(tx);
  };

  await assert.rejects(
    () =>
      deliveryChallanService.dispatch(
        dispatched.id,
        adminActor,
        {
          dispatchDate: "2026-12-16",
          courierCompany: "SELF",
          selfPersonName: "Ravi",
        },
        [{ path: file.path, name: file.name }],
      ),
    (err: any) => err?.statusCode === 409,
  );
  assert.equal(fs.existsSync(file.abs), false);
});

test("receivePod on legacy-only DC seeds legacy document row before appending new document and preserves path privacy", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file = makeTempPodFile("appended-pod.pdf");

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file.abs)) fs.unlinkSync(file.abs);
  });

  let createdDocs: any[] = [];
  const legacyPath = "delivery-challans/pod/legacy.pdf";
  const legacyName = "legacy.pdf";
  const dispatched = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    podStatus: "RECEIVED",
    podReceivedAt: new Date("2026-12-16T09:00:00.000Z"),
    podFilePath: legacyPath,
    podFileName: legacyName,
    podDocuments: [],
  });

  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => ({
    ...dispatched,
    podDocuments: createdDocs.map((d, idx) => ({
      id: `doc_${idx + 1}`,
      fileName: d.fileName,
      filePath: d.filePath,
      createdAt: new Date("2026-12-16T10:00:00.000Z"),
    })),
  });
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dispatched.id }],
      deliveryChallan: {
        findFirst: async () => dispatched,
        updateMany: async () => ({ count: 1 }),
      },
      deliveryChallanPodDocument: {
        count: async () => 0,
        createMany: async ({ data }: any) => {
          createdDocs = data;
          return { count: data.length };
        },
      },
      auditLog: { create: async () => ({}) },
    };
    return fn(tx);
  };

  const result = await deliveryChallanService.receivePod(
    dispatched.id,
    [{ path: file.path, name: file.name }],
    adminActor,
  );

  assert.deepEqual(createdDocs, [
    { deliveryChallanId: dispatched.id, filePath: legacyPath, fileName: legacyName },
    { deliveryChallanId: dispatched.id, filePath: file.path, fileName: file.name },
  ]);
  assert.equal(result.podFilePath, null);
  assert.equal(result.podDocuments?.length, 2);
  assert.deepEqual(
    result.podDocuments?.map((d) => d.name),
    [legacyName, file.name],
  );
  for (const doc of result.podDocuments ?? []) {
    assert.equal("filePath" in (doc as any), false);
  }
});

test("DispatchDeliveryChallanDto allows omitting courier metadata", async () => {
  const { DispatchDeliveryChallanDto } = await import("@/modules/delivery-challans/dto.mts");
  const parsed = DispatchDeliveryChallanDto.safeParse({ dispatchDate: "2026-12-16" });
  assert.equal(parsed.success, true);
});

test("dispatch without courier metadata leaves absent courier fields null when 0 POD files sent", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  let capturedUpdateData: any = null;

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
  });

  const draft = makeDraftChallan();
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => draft;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: draft.id }],
      deliveryChallan: {
        findFirst: async () => draft,
        updateMany: async ({ data }: any) => {
          capturedUpdateData = data;
          return { count: 1 };
        },
      },
      deliveryChallanPodDocument: {
        createMany: async () => {
          throw new Error("Should not create POD documents when 0 files uploaded");
        },
      },
      auditLog: { create: async () => ({}) },
    };
    return fn(tx);
  };

  await deliveryChallanService.dispatch(draft.id, adminActor, {
    dispatchDate: "2026-12-16",
  });

  assert.equal(capturedUpdateData.courierCompany, null);
  assert.equal(capturedUpdateData.courierOtherName, null);
  assert.equal(capturedUpdateData.selfCompanyName, null);
  assert.equal(capturedUpdateData.selfPersonName, null);
  assert.equal(capturedUpdateData.docketNumber, null);
  assert.equal(capturedUpdateData.trackingLink, null);
  assert.equal(capturedUpdateData.podStatus, "PENDING");
  assert.equal(capturedUpdateData.podDueDate.toISOString(), "2026-12-19T00:00:00.000Z");
});

test("dispatch without courier metadata preserves existing DC courier fields and closes with POD", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file = makeTempPodFile("pod-no-courier.pdf");
  let capturedUpdateData: any = null;

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file.abs)) fs.unlinkSync(file.abs);
  });

  const draft = makeDraftChallan({
    courierCompany: "BLUEDART",
    docketNumber: "BD123456",
    trackingLink: "https://example.com/track/BD123456",
  });
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => draft;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: draft.id }],
      deliveryChallan: {
        findFirst: async () => draft,
        updateMany: async ({ data }: any) => {
          capturedUpdateData = data;
          return { count: 1 };
        },
      },
      deliveryChallanPodDocument: {
        createMany: async ({ data }: any) => ({ count: data.length }),
      },
      auditLog: { create: async () => ({}) },
    };
    return fn(tx);
  };

  await deliveryChallanService.dispatch(
    draft.id,
    adminActor,
    { dispatchDate: "2026-12-16" },
    [{ path: file.path, name: file.name }],
  );

  assert.equal(capturedUpdateData.courierCompany, "BLUEDART");
  assert.equal(capturedUpdateData.docketNumber, "BD123456");
  assert.equal(capturedUpdateData.trackingLink, "https://example.com/track/BD123456");
  assert.equal(capturedUpdateData.podStatus, "RECEIVED");
  assert.equal(capturedUpdateData.podDueDate, null);
});

test("removePodDocument rejects foreign or missing document with 404", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
  });

  const dc = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    podStatus: "RECEIVED",
  });
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dc;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dc.id }],
      deliveryChallan: { findFirst: async () => dc },
      deliveryChallanPodDocument: {
        findFirst: async () => null,
        delete: async () => {
          throw new Error("Should not delete missing doc");
        },
      },
    };
    return fn(tx);
  };

  await assert.rejects(
    () => deliveryChallanService.removePodDocument(dc.id, "foreign_doc_id", adminActor),
    (err: any) => err?.statusCode === 404,
  );
});

test("removePodDocument last-file removal reopens PENDING with 3-day reminder and unlinks file", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file = makeTempPodFile("last-pod.pdf");

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file.abs)) fs.unlinkSync(file.abs);
  });

  const dispatchDate = new Date("2026-12-10T00:00:00.000Z");
  const dc = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    dispatchDate,
    podStatus: "RECEIVED",
    podReceivedAt: new Date("2026-12-11T10:00:00.000Z"),
    podFilePath: file.path,
    podFileName: file.name,
  });

  let capturedUpdateData: any = null;
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dc;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dc.id }],
      deliveryChallan: {
        findFirst: async () => dc,
        updateMany: async ({ data }: any) => {
          capturedUpdateData = data;
          return { count: 1 };
        },
      },
      deliveryChallanPodDocument: {
        findFirst: async () => ({ id: "doc_1", filePath: file.path, fileName: file.name }),
        delete: async () => ({ id: "doc_1" }),
        findMany: async () => [],
      },
    };
    return fn(tx);
  };

  await deliveryChallanService.removePodDocument(dc.id, "doc_1", adminActor);

  assert.equal(capturedUpdateData.podStatus, "PENDING");
  assert.equal(capturedUpdateData.podReceivedAt, null);
  assert.equal(capturedUpdateData.podFilePath, null);
  assert.equal(capturedUpdateData.podFileName, null);
  assert.equal(
    capturedUpdateData.podDueDate.toISOString(),
    "2026-12-13T00:00:00.000Z",
  );
  assert.equal(fs.existsSync(file.abs), false);
});

test("removePodDocument multi-file deletion preserves RECEIVED status and updates legacy pointer", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file1 = makeTempPodFile("multi-pod-1.pdf");
  const file2 = makeTempPodFile("multi-pod-2.pdf");

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file1.abs)) fs.unlinkSync(file1.abs);
    if (fs.existsSync(file2.abs)) fs.unlinkSync(file2.abs);
  });

  const receivedAt = new Date("2026-12-11T10:00:00.000Z");
  const dc = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    podStatus: "RECEIVED",
    podReceivedAt: receivedAt,
    podFilePath: file1.path,
    podFileName: file1.name,
  });

  let capturedUpdateData: any = null;
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dc;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dc.id }],
      deliveryChallan: {
        findFirst: async () => dc,
        updateMany: async ({ data }: any) => {
          capturedUpdateData = data;
          return { count: 1 };
        },
      },
      deliveryChallanPodDocument: {
        findFirst: async () => ({ id: "doc_1", filePath: file1.path, fileName: file1.name }),
        delete: async () => ({ id: "doc_1" }),
        findMany: async () => [{ id: "doc_2", filePath: file2.path, fileName: file2.name }],
      },
    };
    return fn(tx);
  };

  await deliveryChallanService.removePodDocument(dc.id, "doc_1", adminActor);

  assert.equal(capturedUpdateData.podStatus, "RECEIVED");
  assert.equal(capturedUpdateData.podDueDate, null);
  assert.equal(capturedUpdateData.podFilePath, file2.path);
  assert.equal(capturedUpdateData.podFileName, file2.name);
  assert.equal(fs.existsSync(file1.abs), false);
  assert.equal(fs.existsSync(file2.abs), true);
});

test("removePodDocument retains file on disk when DB transaction fails", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file = makeTempPodFile("db-fail-pod.pdf");

  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file.abs)) fs.unlinkSync(file.abs);
  });

  const dc = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    podStatus: "RECEIVED",
  });
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dc;
  (prisma as any).$transaction = async () => {
    throw new Error("Simulated DB failure");
  };

  await assert.rejects(
    () => deliveryChallanService.removePodDocument(dc.id, "doc_1", adminActor),
    /Simulated DB failure/,
  );
  assert.equal(fs.existsSync(file.abs), true);
});

test("removeLegacyPodFile removes a legacy-only POD and restores the reminder", async (t) => {
  const origFindFirst = prisma.deliveryChallan.findFirst;
  const origBranchFindFirst = prisma.branch.findFirst;
  const origTx = prisma.$transaction;
  const file = makeTempPodFile("legacy-only-pod.pdf");
  t.after(() => {
    (prisma.deliveryChallan as any).findFirst = origFindFirst;
    (prisma.branch as any).findFirst = origBranchFindFirst;
    (prisma as any).$transaction = origTx;
    if (fs.existsSync(file.abs)) fs.unlinkSync(file.abs);
  });

  const dispatchDate = new Date("2026-12-10T00:00:00.000Z");
  const dc = makeDraftChallan({
    status: DeliveryChallanStatus.DISPATCHED,
    dispatchDate,
    podStatus: "RECEIVED",
    podReceivedAt: new Date("2026-12-11T10:00:00.000Z"),
    podFilePath: file.path,
    podFileName: file.name,
    podDocuments: [],
  });
  let capturedUpdateData: any = null;
  (prisma.branch as any).findFirst = async () => ({ id: "branch_1", isActive: true });
  (prisma.deliveryChallan as any).findFirst = async () => dc;
  (prisma as any).$transaction = async (fn: any) => {
    const tx = {
      $queryRaw: async () => [{ id: dc.id }],
      deliveryChallan: {
        findFirst: async () => dc,
        updateMany: async ({ data }: any) => {
          capturedUpdateData = data;
          return { count: 1 };
        },
      },
      deliveryChallanPodDocument: {
        count: async () => 0,
      },
    };
    return fn(tx);
  };

  await deliveryChallanService.removeLegacyPodFile(dc.id, adminActor);

  assert.equal(capturedUpdateData.podStatus, "PENDING");
  assert.equal(capturedUpdateData.podReceivedAt, null);
  assert.equal(capturedUpdateData.podFilePath, null);
  assert.equal(capturedUpdateData.podFileName, null);
  assert.equal(capturedUpdateData.podDueDate.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(fs.existsSync(file.abs), false);
});
