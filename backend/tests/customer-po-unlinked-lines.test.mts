import test from "node:test";
import assert from "node:assert/strict";
import type { JWTPayload } from "@/lib/jwt.mts";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";

const { CustomerPoLineInputSchema } = await import(
  "@/modules/customer-pos/dto.mts"
);
const { ensureCatalogProductsForUnlinkedLines } = await import(
  "@/modules/inventory/product-validate.mts"
);
const { default: inventoryRepository } = await import(
  "@/modules/inventory/repository.mts"
);
const { prisma } = await import("@/lib/prisma.mts");
const { default: AuditService } = await import(
  "@/utils/audit.service.mts"
);

const adminActor: JWTPayload = {
  id: "user_admin_1",
  email: "admin@example.com",
  name: "Admin User",
  role: "SUPER_ADMIN",
};

const techActor: JWTPayload = {
  id: "tech_1",
  email: "tech@example.com",
  name: "Tech User",
  role: "TECHNICIAN",
};

test("CustomerPoLineInputSchema allows omitted productId when description is non-empty", () => {
  const parsed = CustomerPoLineInputSchema.safeParse({
    description: "Custom Fiber Patch Cord",
    orderedQty: 3,
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.productId, undefined);
    assert.equal(parsed.data.description, "Custom Fiber Patch Cord");
    assert.equal(parsed.data.orderedQty, 3);
  }
});

test("CustomerPoLineInputSchema rejects omitted productId when description is missing or blank", () => {
  for (const input of [
    { orderedQty: 2 },
    { description: "", orderedQty: 2 },
    { description: "   ", orderedQty: 2 },
  ]) {
    const parsed = CustomerPoLineInputSchema.safeParse(input);
    assert.equal(parsed.success, false);
  }
});

test("ensureCatalogProductsForUnlinkedLines throws 403 for technician without INVENTORY create when no matching product exists", async () => {
  const origTechFindUnique = prisma.technician.findUnique;
  const origFindByName = inventoryRepository.findActiveByNameExact;

  prisma.technician.findUnique = (async () => ({
    orgRole: { isActive: true, permissions: [] },
    permissionOverrides: [],
  })) as typeof prisma.technician.findUnique;

  inventoryRepository.findActiveByNameExact = (async () => null) as typeof inventoryRepository.findActiveByNameExact;

  try {
    await assert.rejects(
      () =>
        ensureCatalogProductsForUnlinkedLines(
          [{ description: "Unlisted Cable", orderedQty: 2 } as {
            productId?: string | null;
            description?: string | null;
            orderedQty: number;
          }],
          techActor,
          undefined,
          { source: "customer_po_auto", requireLinkedProduct: true },
        ),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.equal((err as { statusCode?: unknown }).statusCode, 403);
        assert.match(err.message, /existing catalog product/i);
        assert.match(err.message, /Inventory Create permission/i);
        return true;
      },
    );
  } finally {
    prisma.technician.findUnique = origTechFindUnique;
    inventoryRepository.findActiveByNameExact = origFindByName;
  }
});

test("ensureCatalogProductsForUnlinkedLines creates non-stock product and audits with customer_po_auto source", async () => {
  const origFindOrCreate = inventoryRepository.findOrCreateNonStockByName;
  const origAuditLog = AuditService.log;

  let capturedCreateInput: Record<string, unknown> | null = null;
  let capturedAuditPayload: Record<string, unknown> | null = null;

  inventoryRepository.findOrCreateNonStockByName = (async (input) => {
    capturedCreateInput = input as Record<string, unknown>;
    return {
      product: {
        id: "prod_auto_1",
        name: input.name,
        sku: input.sku ?? null,
      },
      created: true,
    } as Awaited<ReturnType<typeof inventoryRepository.findOrCreateNonStockByName>>;
  }) as typeof inventoryRepository.findOrCreateNonStockByName;

  AuditService.log = (async (payload) => {
    capturedAuditPayload = payload as Record<string, unknown>;
  }) as typeof AuditService.log;

  try {
    const result = await ensureCatalogProductsForUnlinkedLines(
      [{ description: "Custom Bracket", orderedQty: 4 } as {
        productId?: string | null;
        description?: string | null;
        orderedQty: number;
      }],
      adminActor,
      "127.0.0.1",
      { source: "customer_po_auto", requireLinkedProduct: true },
    );

    assert.equal(result[0].productId, "prod_auto_1");
    assert.equal(capturedCreateInput?.trackInventory, false);
    assert.equal(capturedCreateInput?.requireSerialNumbers, false);
    assert.equal((capturedAuditPayload?.detail as Record<string, unknown>)?.source, "customer_po_auto");
  } finally {
    inventoryRepository.findOrCreateNonStockByName = origFindOrCreate;
    AuditService.log = origAuditLog;
  }
});
