import { AuditAction, type ActorType, type Prisma } from "@prisma/client.ts";
import type { JWTPayload } from "@/lib/jwt.mts";

export type PriceInput =
  | number
  | string
  | Prisma.Decimal
  | { toNumber(): number }
  | null
  | undefined;

export type PurchasePriceInput = PriceInput;

export interface QuoteLinePurchasePriceSnapshot {
  productId?: string | null;
  purchasePrice?: PriceInput;
  unitPrice?: PriceInput;
}

export interface PlannedProductPurchasePriceUpdate {
  productId: string;
  purchasePrice?: number;
  unitPrice?: number;
}

export interface SyncedProductPurchasePriceChange {
  productId: string;
  productName: string;
  oldPurchasePrice: number | null;
  newPurchasePrice: number | null;
  oldUnitPrice: number | null;
  newUnitPrice: number | null;
}

function normalizeProductId(productId: string | null | undefined): string | null {
  if (typeof productId !== "string") return null;
  const trimmed = productId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizePrice(price: PriceInput): number | null {
  if (price == null) return null;

  if (typeof price === "number") {
    return Number.isFinite(price) ? price : null;
  }

  if (typeof price === "string") {
    const trimmed = price.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (
    typeof price === "object" &&
    "toNumber" in price &&
    typeof price.toNumber === "function"
  ) {
    const parsed = price.toNumber();
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Computes which catalog products should have their global `purchasePrice`
 * and/or `unitPrice` (selling price) updated from saved quotation line items.
 *
 * Rules:
 * - Only lines with a non-empty `productId` and non-null finite price
 *   are considered; null/blank prices never clear catalog prices.
 * - On edits (`previousLines` provided), each `(productId, price)` pair
 *   is matched against the multiset of `previousLines` independently for
 *   `purchasePrice` and `unitPrice`. Only genuinely new or changed non-null
 *   values trigger a catalog sync, so saving an old quote with unchanged
 *   prices never reverts a newer catalog price.
 * - If the same product appears multiple times with multiple changed prices,
 *   the last changed quote-line in order wins deterministically.
 */
export function planProductPurchasePriceSync(
  nextLines: ReadonlyArray<QuoteLinePurchasePriceSnapshot>,
  previousLines: ReadonlyArray<QuoteLinePurchasePriceSnapshot> = [],
): PlannedProductPurchasePriceUpdate[] {
  const prevPurchaseCounts = new Map<string, Map<number, number>>();
  const prevUnitCounts = new Map<string, Map<number, number>>();

  const addCount = (
    map: Map<string, Map<number, number>>,
    productId: string,
    value: number | null,
  ) => {
    if (value === null) return;
    let counts = map.get(productId);
    if (!counts) {
      counts = new Map<number, number>();
      map.set(productId, counts);
    }
    counts.set(value, (counts.get(value) ?? 0) + 1);
  };

  for (const line of previousLines) {
    const productId = normalizeProductId(line.productId);
    if (!productId) continue;
    addCount(prevPurchaseCounts, productId, normalizePrice(line.purchasePrice));
    addCount(prevUnitCounts, productId, normalizePrice(line.unitPrice));
  }

  const plannedByProduct = new Map<string, PlannedProductPurchasePriceUpdate>();

  const consumeOrPlan = (
    prevMap: Map<string, Map<number, number>>,
    productId: string,
    value: number | null,
    field: "purchasePrice" | "unitPrice",
  ) => {
    if (value === null) return;
    const counts = prevMap.get(productId);
    const existingCount = counts?.get(value) ?? 0;
    if (existingCount > 0 && counts) {
      counts.set(value, existingCount - 1);
      return;
    }
    const existingPlan = plannedByProduct.get(productId) ?? { productId };
    existingPlan[field] = value;
    plannedByProduct.set(productId, existingPlan);
  };

  for (const line of nextLines) {
    const productId = normalizeProductId(line.productId);
    if (!productId) continue;
    consumeOrPlan(
      prevPurchaseCounts,
      productId,
      normalizePrice(line.purchasePrice),
      "purchasePrice",
    );
    consumeOrPlan(
      prevUnitCounts,
      productId,
      normalizePrice(line.unitPrice),
      "unitPrice",
    );
  }

  return Array.from(plannedByProduct.values());
}

/**
 * Updates `Product.purchasePrice` and/or `Product.unitPrice` in place for active
 * linked products inside the same database transaction as the quotation save.
 * Never creates a new Product.
 */
export async function syncProductPurchasePricesInTx(
  tx: Prisma.TransactionClient,
  plannedUpdates: ReadonlyArray<PlannedProductPurchasePriceUpdate>,
): Promise<SyncedProductPurchasePriceChange[]> {
  if (plannedUpdates.length === 0) return [];

  const productIds = plannedUpdates.map((item) => item.productId);
  const activeProducts = await tx.product.findMany({
    where: {
      id: { in: productIds },
      isActive: true,
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      purchasePrice: true,
      unitPrice: true,
    },
  });

  const productById = new Map(activeProducts.map((p) => [p.id, p]));
  const changes: SyncedProductPurchasePriceChange[] = [];

  for (const planned of plannedUpdates) {
    const product = productById.get(planned.productId);
    if (!product) continue;

    const oldPurchasePrice =
      product.purchasePrice != null ? Number(product.purchasePrice) : null;
    const oldUnitPrice =
      product.unitPrice != null ? Number(product.unitPrice) : null;

    const data: { purchasePrice?: number; unitPrice?: number } = {};
    if (
      planned.purchasePrice !== undefined &&
      oldPurchasePrice !== planned.purchasePrice
    ) {
      data.purchasePrice = planned.purchasePrice;
    }
    if (
      planned.unitPrice !== undefined &&
      oldUnitPrice !== planned.unitPrice
    ) {
      data.unitPrice = planned.unitPrice;
    }

    if (Object.keys(data).length === 0) continue;

    await tx.product.update({
      where: { id: product.id },
      data,
    });

    changes.push({
      productId: product.id,
      productName: product.name,
      oldPurchasePrice,
      newPurchasePrice: data.purchasePrice ?? oldPurchasePrice,
      oldUnitPrice,
      newUnitPrice: data.unitPrice ?? oldUnitPrice,
    });
  }

  return changes;
}

/**
 * Writes post-commit audit logs for catalog purchase-price updates triggered by
 * quotation saves. Audit failures are caught and logged without failing save.
 */
export async function logSyncedProductPurchasePrices(params: {
  changes: ReadonlyArray<SyncedProductPurchasePriceChange>;
  actor: JWTPayload;
  actorType: ActorType;
  quotationId: string;
  quoteNo: string;
  ip?: string;
}): Promise<void> {
  const { changes, actor, actorType, quotationId, quoteNo, ip } = params;
  if (changes.length === 0) return;

  try {
    const { default: AuditService, auditPerformerFields } = await import(
      "@/utils/audit.service.mts"
    );
    for (const change of changes) {
      await AuditService.log({
        action: AuditAction.INVENTORY_ITEM_UPDATED,
        actorType,
        ...auditPerformerFields(actor, actorType),
        actorName: actor.name,
        entityType: "Product",
        entityId: change.productId,
        detail: {
          source: "quotation",
          quotationId,
          quoteNo,
          productId: change.productId,
          productName: change.productName,
          oldPurchasePrice: change.oldPurchasePrice,
          newPurchasePrice: change.newPurchasePrice,
          oldUnitPrice: change.oldUnitPrice,
          newUnitPrice: change.newUnitPrice,
        },
        ipAddress: ip,
      });
    }
  } catch (err) {
    console.error(
      "[QuotationProductPriceSync] Failed to write audit log:",
      err,
    );
  }
}
