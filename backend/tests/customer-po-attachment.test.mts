import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  CreateCustomerPoDto,
  UpdateCustomerPoDto,
} from "../src/modules/customer-pos/dto.mts";
import {
  CUSTOMER_PO_DIR,
  resolveConfinedCustomerPoFilePath,
  safeUnlinkCustomerPoFile,
} from "../src/modules/customer-pos/upload.mts";
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "test-secret";
const { default: customerPoRouter } = await import(
  "../src/modules/customer-pos/router.mts"
);
const { default: customerPoService, toCustomerPoCatalogProduct } = await import(
  "../src/modules/customer-pos/service.mts"
);
const { prisma } = await import("../src/lib/prisma.mts");
const { default: AuditService } = await import(
  "../src/utils/audit.service.mts"
);
import type { JWTPayload } from "../src/middlewares/authMiddleware.mts";

const adminActor: JWTPayload = {
  id: "cm00000000000000000000001",
  role: "SUPER_ADMIN",
  name: "Admin User",
  email: "admin@example.com",
  branchId: "branch-1",
  isSystemAdmin: true,
};

test("CreateCustomerPoDto and UpdateCustomerPoDto strip client-supplied filePath/fileName", () => {
  const createParsed = CreateCustomerPoDto.parse({
    poNumber: "PO-100",
    customerId: "cm00000000000000000000002",
    receivedDate: "2026-12-16",
    filePath: "../../etc/passwd",
    fileName: "evil.txt",
  });
  assert.equal("filePath" in createParsed, false);
  assert.equal("fileName" in createParsed, false);

  const updateParsed = UpdateCustomerPoDto.parse({
    poNumber: "PO-101",
    receivedDate: "2026-12-16",
    removeFile: "true",
    lines: JSON.stringify([
      { productId: "cm00000000000000000000003", orderedQty: 2 },
    ]),
    filePath: "../../etc/passwd",
    fileName: "evil.txt",
  });
  assert.equal("filePath" in updateParsed, false);
  assert.equal("fileName" in updateParsed, false);
  assert.equal(updateParsed.removeFile, true);
  assert.ok(updateParsed.receivedDate instanceof Date);
  assert.equal(updateParsed.lines?.length, 1);
});

test("safeUnlinkCustomerPoFile confines deletion to CUSTOMER_PO_DIR and tolerates ENOENT", () => {
  const tempFile = path.join(CUSTOMER_PO_DIR, `test-unlink-${Date.now()}.pdf`);
  fs.writeFileSync(tempFile, "dummy");
  assert.equal(fs.existsSync(tempFile), true);

  safeUnlinkCustomerPoFile(`customer-pos/${path.basename(tempFile)}`);
  assert.equal(fs.existsSync(tempFile), false);

  // Should not throw on ENOENT
  safeUnlinkCustomerPoFile(`customer-pos/non-existent-${Date.now()}.pdf`);

  // Should not unlink outside CUSTOMER_PO_DIR
  const outsideFile = path.resolve(CUSTOMER_PO_DIR, "..", `outside-${Date.now()}.txt`);
  fs.writeFileSync(outsideFile, "keep");
  try {
    safeUnlinkCustomerPoFile(`../${path.basename(outsideFile)}`);
    assert.equal(fs.existsSync(outsideFile), true);
  } finally {
    if (fs.existsSync(outsideFile)) fs.unlinkSync(outsideFile);
  }
});

test("safeUnlinkCustomerPoFile blocks symlinked parent directory escape", (t) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const outsideDir = path.resolve(CUSTOMER_PO_DIR, "..", `outside-dir-${suffix}`);
  const outsideFile = path.join(outsideDir, "target.pdf");
  const symlinkDir = path.join(CUSTOMER_PO_DIR, `symlink-parent-${suffix}`);

  fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(outsideFile, "keep");

  try {
    try {
      fs.symlinkSync(outsideDir, symlinkDir, "dir");
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EPERM" || code === "EACCES" || code === "ENOSYS") {
        t.skip(`OS permissions do not allow creating symlinks (${code})`);
        return;
      }
      throw err;
    }

    safeUnlinkCustomerPoFile(`customer-pos/${path.basename(symlinkDir)}/target.pdf`);
    assert.equal(fs.existsSync(outsideFile), true);
  } finally {
    if (fs.existsSync(symlinkDir)) fs.unlinkSync(symlinkDir);
    if (fs.existsSync(outsideFile)) fs.unlinkSync(outsideFile);
    if (fs.existsSync(outsideDir)) fs.rmdirSync(outsideDir);
  }
});

test("customerPoService.update rejects removeFile+upload and cleans up newly uploaded file", async () => {
  const newFile = path.join(CUSTOMER_PO_DIR, `test-conflict-${Date.now()}.pdf`);
  fs.writeFileSync(newFile, "new");

  await assert.rejects(
    () =>
      customerPoService.update(
        "cm00000000000000000000010",
        { removeFile: true },
        adminActor,
        {
          filePath: `customer-pos/${path.basename(newFile)}`,
          fileName: "new.pdf",
        },
      ),
    /Cannot upload a new file and remove the existing file/,
  );

  assert.equal(fs.existsSync(newFile), false);
});

test("customerPoService.update cleans up new file on DB failure and preserves old file", async () => {
  const oldFile = path.join(CUSTOMER_PO_DIR, `test-old-fail-${Date.now()}.pdf`);
  const newFile = path.join(CUSTOMER_PO_DIR, `test-new-fail-${Date.now()}.pdf`);
  fs.writeFileSync(oldFile, "old");
  fs.writeFileSync(newFile, "new");

  const origEnsureExists = customerPoService.ensureExists;
  const origTx = prisma.$transaction;

  customerPoService.ensureExists = (async () => ({
    id: "cm00000000000000000000010",
    poNumber: "PO-10",
    customerId: "cm00000000000000000000002",
    branchId: "branch-1",
    quotationId: null,
    status: "RECEIVED",
    filePath: `customer-pos/${path.basename(oldFile)}`,
    fileName: "old.pdf",
    lines: [],
  })) as unknown as typeof customerPoService.ensureExists;

  prisma.$transaction = (async () => {
    throw new Error("Simulated DB failure");
  }) as unknown as typeof prisma.$transaction;

  try {
    await assert.rejects(
      () =>
        customerPoService.update(
          "cm00000000000000000000010",
          { notes: "updated" },
          adminActor,
          {
            filePath: `customer-pos/${path.basename(newFile)}`,
            fileName: "new.pdf",
          },
        ),
      /Simulated DB failure/,
    );
    assert.equal(fs.existsSync(newFile), false);
    assert.equal(fs.existsSync(oldFile), true);
  } finally {
    customerPoService.ensureExists = origEnsureExists;
    prisma.$transaction = origTx;
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
    if (fs.existsSync(newFile)) fs.unlinkSync(newFile);
  }
});

test("customerPoService.update unlinks old file after commit and logs attachmentAction", async () => {
  const oldFile = path.join(CUSTOMER_PO_DIR, `test-old-ok-${Date.now()}.pdf`);
  const newFile = path.join(CUSTOMER_PO_DIR, `test-new-ok-${Date.now()}.pdf`);
  fs.writeFileSync(oldFile, "old");
  fs.writeFileSync(newFile, "new");

  const origEnsureExists = customerPoService.ensureExists;
  const origTx = prisma.$transaction;
  const origAuditLog = AuditService.log;
  const auditCalls: Array<Record<string, unknown>> = [];

  customerPoService.ensureExists = (async () => ({
    id: "cm00000000000000000000010",
    poNumber: "PO-10",
    customerId: "cm00000000000000000000002",
    branchId: "branch-1",
    quotationId: null,
    status: "RECEIVED",
    filePath: `customer-pos/${path.basename(oldFile)}`,
    fileName: "old.pdf",
    lines: [],
  })) as unknown as typeof customerPoService.ensureExists;

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const fakeTx = {
      $queryRaw: async () => [{ id: "cm00000000000000000000010" }],
      deliveryChallan: { count: async () => 0 },
      customerPurchaseOrder: {
        findUnique: async () => ({
          filePath: `customer-pos/${path.basename(oldFile)}`,
        }),
        update: async () => ({
          id: "cm00000000000000000000010",
          poNumber: "PO-10",
          customerId: "cm00000000000000000000002",
          branchId: "branch-1",
          quotationId: null,
          receivedDate: new Date("2026-12-16"),
          status: "RECEIVED",
          filePath: `customer-pos/${path.basename(newFile)}`,
          fileName: "new.pdf",
          notes: null,
          isDeleted: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          customer: null,
          branch: null,
          quotation: null,
          lines: [],
        }),
      },
    };
    return fn(fakeTx);
  }) as unknown as typeof prisma.$transaction;

  AuditService.log = (async (payload: Record<string, unknown>) => {
    auditCalls.push(payload);
  }) as unknown as typeof AuditService.log;

  try {
    const updated = await customerPoService.update(
      "cm00000000000000000000010",
      {},
      adminActor,
      {
        filePath: `customer-pos/${path.basename(newFile)}`,
        fileName: "new.pdf",
      },
    );
    assert.equal(updated.fileName, "new.pdf");
    assert.equal(fs.existsSync(oldFile), false);
    assert.equal(fs.existsSync(newFile), true);
    assert.equal(auditCalls.length, 1);
    assert.equal(
      (auditCalls[0].detail as Record<string, unknown>)?.attachmentAction,
      "REPLACED",
    );
  } finally {
    customerPoService.ensureExists = origEnsureExists;
    prisma.$transaction = origTx;
    AuditService.log = origAuditLog;
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
    if (fs.existsSync(newFile)) fs.unlinkSync(newFile);
  }
});

test("customerPoService.update preserves new file when post-commit code throws", async () => {
  const newFile = path.join(CUSTOMER_PO_DIR, `test-post-commit-${Date.now()}.pdf`);
  fs.writeFileSync(newFile, "new");

  const origEnsureExists = customerPoService.ensureExists;
  const origTx = prisma.$transaction;
  const origAuditLog = AuditService.log;

  customerPoService.ensureExists = (async () => ({
    id: "cm00000000000000000000010",
    poNumber: "PO-10",
    customerId: "cm00000000000000000000002",
    branchId: "branch-1",
    quotationId: null,
    status: "RECEIVED",
    filePath: null,
    fileName: null,
    notes: null,
    lines: [],
  })) as unknown as typeof customerPoService.ensureExists;

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const fakeTx = {
      $queryRaw: async () => [{ id: "cm00000000000000000000010" }],
      customerPurchaseOrder: {
        findUnique: async () => ({
          filePath: null,
        }),
        update: async () => ({
          id: "cm00000000000000000000010",
          poNumber: "PO-10",
          customerId: "cm00000000000000000000002",
          branchId: "branch-1",
          quotationId: null,
          receivedDate: new Date("2026-12-16"),
          status: "RECEIVED",
          filePath: `customer-pos/${path.basename(newFile)}`,
          fileName: "new.pdf",
          notes: null,
          isDeleted: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          customer: null,
          branch: null,
          quotation: null,
          lines: [],
        }),
      },
    };
    return fn(fakeTx);
  }) as unknown as typeof prisma.$transaction;

  AuditService.log = (() => {
    throw new Error("Simulated post-commit audit error");
  }) as unknown as typeof AuditService.log;

  try {
    await assert.rejects(
      () =>
        customerPoService.update(
          "cm00000000000000000000010",
          {},
          adminActor,
          {
            filePath: `customer-pos/${path.basename(newFile)}`,
            fileName: "new.pdf",
          },
        ),
      /Simulated post-commit audit error/,
    );
    assert.equal(fs.existsSync(newFile), true);
  } finally {
    customerPoService.ensureExists = origEnsureExists;
    prisma.$transaction = origTx;
    AuditService.log = origAuditLog;
    if (fs.existsSync(newFile)) fs.unlinkSync(newFile);
  }
});


test("customerPoService.update unlinks locked filePath and uses it for audit action instead of stale initial read", async () => {
  const staleFile = path.join(CUSTOMER_PO_DIR, `test-stale-${Date.now()}.pdf`);
  const lockedFile = path.join(CUSTOMER_PO_DIR, `test-locked-${Date.now()}.pdf`);
  const newFile = path.join(CUSTOMER_PO_DIR, `test-new-race-${Date.now()}.pdf`);
  fs.writeFileSync(staleFile, "stale");
  fs.writeFileSync(lockedFile, "locked");
  fs.writeFileSync(newFile, "new");

  const origEnsureExists = customerPoService.ensureExists;
  const origTx = prisma.$transaction;
  const origAuditLog = AuditService.log;
  let capturedAuditDetail: Record<string, unknown> | undefined;

  customerPoService.ensureExists = (async () => ({
    id: "cm00000000000000000000020",
    poNumber: "PO-20",
    customerId: "cm00000000000000000000002",
    branchId: "branch-1",
    quotationId: null,
    status: "RECEIVED",
    filePath: `customer-pos/${path.basename(staleFile)}`,
    fileName: "stale.pdf",
    lines: [],
  })) as unknown as typeof customerPoService.ensureExists;

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      $queryRaw: async () => [{ id: "cm00000000000000000000020" }],
      customerPurchaseOrder: {
        findUnique: async () => ({
          filePath: `customer-pos/${path.basename(lockedFile)}`,
        }),
        update: async () => ({
          id: "cm00000000000000000000020",
          poNumber: "PO-20",
          customerId: "cm00000000000000000000002",
          branchId: "branch-1",
          quotationId: null,
          receivedDate: new Date("2026-12-16"),
          status: "RECEIVED",
          filePath: `customer-pos/${path.basename(newFile)}`,
          fileName: "new.pdf",
          notes: null,
          isDeleted: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          customer: { id: "cm00000000000000000000002", name: "Acme" },
          branch: { id: "branch-1", name: "HQ", code: "HQ" },
          quotation: null,
          lines: [],
        }),
      },
    })) as unknown as typeof prisma.$transaction;

  AuditService.log = (async (entry: { detail?: Record<string, unknown> }) => {
    capturedAuditDetail = entry.detail;
  }) as unknown as typeof AuditService.log;

  try {
    await customerPoService.update(
      "cm00000000000000000000020",
      {},
      adminActor,
      {
        filePath: `customer-pos/${path.basename(newFile)}`,
        fileName: "new.pdf",
      },
    );

    assert.equal(fs.existsSync(lockedFile), false);
    assert.equal(fs.existsSync(staleFile), true);
    assert.equal(fs.existsSync(newFile), true);
    assert.equal(capturedAuditDetail?.attachmentAction, "REPLACED");
  } finally {
    customerPoService.ensureExists = origEnsureExists;
    prisma.$transaction = origTx;
    AuditService.log = origAuditLog;
    if (fs.existsSync(staleFile)) fs.unlinkSync(staleFile);
    if (fs.existsSync(lockedFile)) fs.unlinkSync(lockedFile);
    if (fs.existsSync(newFile)) fs.unlinkSync(newFile);
  }
});

test("toCustomerPoCatalogProduct returns only safe catalog fields", () => {
  const result = toCustomerPoCatalogProduct({
    id: "prod-1",
    name: "Thermal Printer",
    sku: "TP-100",
    description: "203dpi printer",
    unit: "NOS",
    hsnSac: "8443",
    purchasePrice: 5000,
    sellingPrice: 7500,
    gstRate: 18,
    warrantyMonths: 12,
    stockQty: 10,
  } as unknown as Parameters<typeof toCustomerPoCatalogProduct>[0]);

  assert.deepEqual(Object.keys(result).sort(), [
    "description",
    "hsnSac",
    "id",
    "name",
    "sku",
    "unit",
  ]);
  assert.equal("purchasePrice" in result, false);
  assert.equal("sellingPrice" in result, false);
  assert.equal("gstRate" in result, false);
  assert.equal("warrantyMonths" in result, false);
  assert.equal("stockQty" in result, false);
});

test("resolveConfinedCustomerPoFilePath confines paths to CUSTOMER_PO_DIR and returns 404 when missing", (t) => {
  const validFile = path.join(CUSTOMER_PO_DIR, `test-getfile-${Date.now()}.pdf`);
  fs.writeFileSync(validFile, "ok");

  try {
    const resolved = resolveConfinedCustomerPoFilePath(
      `customer-pos/${path.basename(validFile)}`,
    );
    assert.equal(resolved, fs.realpathSync(validFile));

    assert.throws(
      () => resolveConfinedCustomerPoFilePath(`customer-pos/missing-${Date.now()}.pdf`),
      (err: { statusCode?: number }) => err.statusCode === 404,
    );

    assert.throws(
      () => resolveConfinedCustomerPoFilePath("../outside.pdf"),
      (err: { statusCode?: number }) => err.statusCode === 400,
    );

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const outsideFile = path.resolve(CUSTOMER_PO_DIR, "..", `outside-getfile-${suffix}.pdf`);
    const symlinkFile = path.join(CUSTOMER_PO_DIR, `symlink-getfile-${suffix}.pdf`);
    fs.writeFileSync(outsideFile, "secret");
    try {
      fs.symlinkSync(outsideFile, symlinkFile, "file");
      assert.throws(
        () =>
          resolveConfinedCustomerPoFilePath(
            `customer-pos/${path.basename(symlinkFile)}`,
          ),
        (err: { statusCode?: number }) => err.statusCode === 400,
      );
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EPERM" || code === "EACCES" || code === "ENOSYS") {
        t.skip(`OS permissions do not allow creating symlinks (${code})`);
      } else {
        throw err;
      }
    } finally {
      if (fs.existsSync(symlinkFile)) fs.unlinkSync(symlinkFile);
      if (fs.existsSync(outsideFile)) fs.unlinkSync(outsideFile);
    }
  } finally {
    if (fs.existsSync(validFile)) fs.unlinkSync(validFile);
  }
});

test("customer-pos router cleans up uploaded PO file on DTO validation failure and preserves on valid request", async () => {
  type Layer = {
    route?: {
      path: string;
      methods: Record<string, boolean>;
      stack: Array<{ handle: (...args: any[]) => unknown }>;
    };
  };
  const stack = (customerPoRouter as unknown as { stack: Layer[] }).stack;

  const postLayer = stack.find(
    (l) => l.route?.path === "/" && l.route.methods.post,
  );
  const patchLayer = stack.find(
    (l) => l.route?.path === "/:id" && l.route.methods.patch,
  );
  assert.ok(postLayer?.route, "POST / route should exist");
  assert.ok(patchLayer?.route, "PATCH /:id route should exist");

  const runValidationAndCleanup = async (
    routeStack: Array<{ handle: (...args: any[]) => unknown }>,
    validateIndex: number,
    req: Record<string, unknown>,
  ): Promise<unknown> => {
    const validateMw = routeStack[validateIndex].handle;
    const cleanupMw = routeStack[validateIndex + 1].handle;
    assert.equal(cleanupMw.length, 4, "cleanup middleware must be 4-arg error handler");

    let capturedErr: unknown = null;
    await new Promise<void>((resolve) => {
      validateMw(req, {}, (err?: unknown) => {
        if (err) {
          cleanupMw(err, req, {}, (forwarded?: unknown) => {
            capturedErr = forwarded;
            resolve();
          });
        } else {
          resolve();
        }
      });
    });
    return capturedErr;
  };

  // POST /: validate(CreateCustomerPoDto) is at index 2, cleanup at 3
  const postInvalidFile = path.join(CUSTOMER_PO_DIR, `router-post-invalid-${Date.now()}.pdf`);
  fs.writeFileSync(postInvalidFile, "dummy");
  const postInvalidErr = await runValidationAndCleanup(
    postLayer.route.stack,
    2,
    {
      body: {}, // missing required fields
      customerPoFilePath: `customer-pos/${path.basename(postInvalidFile)}`,
    },
  );
  assert.ok(postInvalidErr, "invalid POST body should fail validation");
  assert.equal(fs.existsSync(postInvalidFile), false, "uploaded file should be unlinked on POST validation failure");

  const postValidFile = path.join(CUSTOMER_PO_DIR, `router-post-valid-${Date.now()}.pdf`);
  fs.writeFileSync(postValidFile, "dummy");
  try {
    const postValidErr = await runValidationAndCleanup(
      postLayer.route.stack,
      2,
      {
        body: {
          poNumber: "PO-VALID-1",
          customerId: "cm00000000000000000000002",
          receivedDate: "2026-12-16",
        },
        customerPoFilePath: `customer-pos/${path.basename(postValidFile)}`,
      },
    );
    assert.equal(postValidErr, null);
    assert.equal(fs.existsSync(postValidFile), true, "uploaded file should be preserved on valid POST");
  } finally {
    if (fs.existsSync(postValidFile)) fs.unlinkSync(postValidFile);
  }

  // PATCH /:id: validate(UpdateCustomerPoDto) is at index 3, cleanup at 4
  const patchInvalidFile = path.join(CUSTOMER_PO_DIR, `router-patch-invalid-${Date.now()}.pdf`);
  fs.writeFileSync(patchInvalidFile, "dummy");
  const patchInvalidErr = await runValidationAndCleanup(
    patchLayer.route.stack,
    3,
    {
      body: { poNumber: "" }, // invalid empty poNumber
      customerPoFilePath: `customer-pos/${path.basename(patchInvalidFile)}`,
    },
  );
  assert.ok(patchInvalidErr, "invalid PATCH body should fail validation");
  assert.equal(fs.existsSync(patchInvalidFile), false, "uploaded file should be unlinked on PATCH validation failure");
});
