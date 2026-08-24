import { AppError } from "@/middlewares/error.middleware.mts";
import inventoryRepository from "./repository.mts";
import {
  applyProductSnapshots,
  type ProductSnapshotSource,
  type SnapshotKind,
} from "./product-snapshot.mts";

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
