import { AppError } from "@/middlewares/error.middleware.mts";
import { AppModule, ActorType, AuditAction } from "@prisma/client.ts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  hasModulePermission,
  loadPermissionsForActor,
} from "@/lib/module-permissions.mts";
import AuditService from "@/utils/audit.service.mts";
import inventoryRepository from "./repository.mts";
import {
  applyProductSnapshots,
  type ProductSnapshotSource,
  type SnapshotKind,
} from "./product-snapshot.mts";

function auditActorFields(actor: JWTPayload) {
  const isTech = actor.role === "TECHNICIAN";
  return {
    actorName: actor.name,
    actorType: isTech ? ActorType.TECHNICIAN : ActorType.USER,
    ...(isTech
      ? { performedByTechnicianId: actor.id }
      : { performedByUserId: actor.id }),
  };
}

/** Ensure every productId exists and is active (one batch query). */
export async function validateLineProductIds(
  productIds: Array<string | null | undefined>,
): Promise<Map<string, ProductSnapshotSource>> {
  const unique = [
    ...new Set(productIds.filter((id): id is string => Boolean(id?.trim()))),
  ];
  if (unique.length === 0) return new Map();

  const products = await inventoryRepository.findActiveByIds(unique);
  const byId = new Map(products.map((p) => [p.id, p as ProductSnapshotSource]));

  for (const id of unique) {
    if (!byId.has(id)) {
      throw new AppError("Product not found or inactive", 404);
    }
  }
  return byId;
}

function splitLineDescription(description?: string | null): {
  name: string;
  extraDescription: string | null;
} {
  const raw = String(description ?? "").trim();
  if (!raw) return { name: "", extraDescription: null };
  const [first, ...rest] = raw.split(/\r?\n/);
  const name = (first ?? "").trim().slice(0, 200);
  const extra = rest.join("\n").trim();
  return { name, extraDescription: extra || null };
}

type QuoteLikeLine = {
  productId?: string | null;
  description?: string | null;
  sku?: string | null;
  hsnSac?: string | null;
  uom?: string | null;
  unitPrice?: number | null;
  gstRate?: number | null;
  warrantyMonths?: number | null;
};

export type UnlinkedLineCatalogOptions = {
  source?: "quotation_auto" | "customer_po_auto";
  requireLinkedProduct?: boolean;
};

/**
 * For quote or Customer PO lines typed without a catalog link: reuse an existing
 * product by name when possible, otherwise create a non-stock catalog item and set productId.
 */
export async function ensureCatalogProductsForUnlinkedLines<
  T extends QuoteLikeLine,
>(
  lines: T[],
  actor?: JWTPayload,
  ip?: string,
  options?: UnlinkedLineCatalogOptions,
): Promise<T[]> {
  const auditSource = options?.source ?? "quotation_auto";
  const requireLinkedProduct = options?.requireLinkedProduct ?? false;
  const technicianCanCreateProducts =
    actor?.role !== "TECHNICIAN" ||
    hasModulePermission(
      await loadPermissionsForActor(actor),
      AppModule.INVENTORY,
      "create",
    );
  const nameCache = new Map<string, string>(); // lower(name) → productId
  const out: T[] = [];

  for (const line of lines) {
    if (line.productId?.trim()) {
      out.push(line);
      continue;
    }

    const { name, extraDescription } = splitLineDescription(line.description);
    if (!name) {
      out.push(line);
      continue;
    }

    const cacheKey = name.toLowerCase();
    let productId = nameCache.get(cacheKey);

    if (!productId) {
      // Product creation follows the technician's Inventory → Create grant.
      // Without it, link an existing product by name and leave new names unlinked.
      if (!technicianCanCreateProducts) {
        const existing =
          await inventoryRepository.findActiveByNameExact(name);
        if (!existing) {
          if (requireLinkedProduct) {
            throw new AppError(
              "Select an existing catalog product or request Inventory Create permission to add a new product",
              403,
            );
          }
          out.push(line);
          continue;
        }
        productId = existing.id;
        nameCache.set(cacheKey, productId);
      } else {
        const code =
          (line.sku?.trim() || line.hsnSac?.trim() || "").slice(0, 80) || null;

        const { product, created } =
          await inventoryRepository.findOrCreateNonStockByName({
            name,
            description: extraDescription,
            sku: code,
            hsnSac: code,
            unit: line.uom?.trim() || null,
            unitPrice:
              line.unitPrice != null && Number.isFinite(Number(line.unitPrice))
                ? Number(line.unitPrice)
                : null,
            defaultGstRate:
              line.gstRate != null && Number.isFinite(Number(line.gstRate))
                ? Number(line.gstRate)
                : null,
            defaultWarrantyMonths:
              line.warrantyMonths != null &&
              Number.isFinite(Number(line.warrantyMonths))
                ? Math.trunc(Number(line.warrantyMonths))
                : null,
            trackInventory: false,
            requireSerialNumbers: false,
            reorderLevel: null,
            isActive: true,
          });

        productId = product.id;

        if (created && actor) {
          void AuditService.log({
            action: AuditAction.INVENTORY_ITEM_CREATED,
            entityType: "Product",
            entityId: product.id,
            ...auditActorFields(actor),
            detail: {
              sku: product.sku,
              name: product.name,
              source: auditSource,
              trackInventory: false,
            },
            ipAddress: ip,
          }).catch((err) =>
            console.error(
              "[audit] INVENTORY_ITEM_CREATED (quote) failed:",
              err,
            ),
          );
        }

        nameCache.set(cacheKey, productId);
      }
    }

    out.push({ ...line, productId });
  }

  return out;
}

/** Validate productIds then fill empty snapshot fields from master (batch). */
export async function validateAndApplyProductSnapshots<
  T extends {
    productId?: string | null;
    description?: string | null;
    sku?: string | null;
    hsnSac?: string | null;
    uom?: string | null;
    unitPrice?: number | null;
    gstRate?: number | null;
    warrantyMonths?: number | null;
  },
>(lines: T[], kind: SnapshotKind): Promise<T[]> {
  const byId = await validateLineProductIds(lines.map((l) => l.productId));
  if (byId.size === 0) return lines;
  return applyProductSnapshots(lines, byId, kind);
}

/** Quote save path: auto-add missing catalog products, then snapshot. */
export async function ensureValidateQuoteProductSnapshots<
  T extends QuoteLikeLine,
>(lines: T[], actor?: JWTPayload, ip?: string): Promise<T[]> {
  const withProducts = await ensureCatalogProductsForUnlinkedLines(
    lines,
    actor,
    ip,
  );
  return validateAndApplyProductSnapshots(withProducts, "quote");
}
