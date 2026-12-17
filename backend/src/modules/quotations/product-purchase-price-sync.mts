import { AuditAction, type ActorType, type Prisma } from "@prisma/client.ts";
import type { JWTPayload } from "@/lib/jwt.mts";

export type PurchasePriceInput =
  | number
  | string
  | Prisma.Decimal
  | { toNumber(): number }
  | null
  | undefined;

export interface QuoteLinePurchasePriceSnapshot {
  productId?: string | null;
  purchasePrice?: PurchasePriceInput;
}

export interface PlannedProductPurchasePriceUpdate {
  productId: string;
  purchasePrice: number;
}

export interface SyncedProductPurchasePriceChange {
  productId: string;
  productName: string;
  oldPurchasePrice: number | null;
  newPurchasePrice: number;
}

function normalizeProductId(productId: string | null | undefined): string | null {
  if (typeof productId !== "string") return null;
  const trimmed = productId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizePurchasePrice(
  purchasePrice: PurchasePriceInput,
): number | null {
  if (purchasePrice == null) return null;

  if (typeof purchasePrice === "number") {
    return Number.isFinite(purchasePrice) ? purchasePrice : null;
  }

  if (typeof purchasePrice === "string") {
    const trimmed = purchasePrice.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (
    typeof purchasePrice === "object" &&
    "toNumber" in purchasePrice &&
    typeof purchasePrice.toNumber === "function"
  ) {
    const parsed = purchasePrice.toNumber();
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Computes which catalog products should have their global `purchasePrice`
 * updated from saved quotation line items.
 *
 * Rules:
 * - Only lines with a non-empty `productId` and non-null finite `purchasePrice`
 *   are considered; null/blank purchase prices never clear catalog prices.
 * - On edits (`previousLines` provided), each `(productId, purchasePrice)` pair
 *   is matched against the multiset of `previousLines`. Only genuinely new or
 *   changed non-null values trigger a catalog sync, so saving an old quote with
 *   unchanged purchase prices never reverts a newer catalog price.
 * - If the same product appears multiple times with multiple changed prices,
 *   the last changed quote-line in order wins deterministically.
 */
export function planProductPurchasePriceSync(
  nextLines: ReadonlyArray<QuoteLinePurchasePriceSnapshot>,
  previousLines: ReadonlyArray<QuoteLinePurchasePriceSnapshot> = [],
): PlannedProductPurchasePriceUpdate[] {
  const previousCounts = new Map<string, Map<number, number>>();

  for (const line of previousLines) {
    const productId = normalizeProductId(line.productId);
    const purchasePrice = normalizePurchasePrice(line.purchasePrice);
    if (!productId || purchasePrice === null) continue;

    let priceCounts = previousCounts.get(productId);
    if (!priceCounts) {
      priceCounts = new Map<number, number>();
      previousCounts.set(productId, priceCounts);
    }
    priceCounts.set(purchasePrice, (priceCounts.get(purchasePrice) ?? 0) + 1);
  }

  const plannedByProduct = new Map<string, number>();

  for (const line of nextLines) {
    const productId = normalizeProductId(line.productId);
    const purchasePrice = normalizePurchasePrice(line.purchasePrice);
    if (!productId || purchasePrice === null) continue;

    const priceCounts = previousCounts.get(productId);
    const existingCount = priceCounts?.get(purchasePrice) ?? 0;
    if (existingCount > 0 && priceCounts) {
      priceCounts.set(purchasePrice, existingCount - 1);
      continue;
    }

    plannedByProduct.set(productId, purchasePrice);
  }

  return Array.from(plannedByProduct.entries()).map(
    ([productId, purchasePrice]) => ({
      productId,
      purchasePrice,
    }),
  );
}

/**
 * Updates `Product.purchasePrice` for active linked products inside the same
 * database transaction as the quotation save.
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
    },
  });

  const productById = new Map(activeProducts.map((p) => [p.id, p]));
  const changes: SyncedProductPurchasePriceChange[] = [];

  for (const planned of plannedUpdates) {
    const product = productById.get(planned.productId);
    if (!product) continue;

    const oldPurchasePrice =
      product.purchasePrice != null ? Number(product.purchasePrice) : null;
    if (oldPurchasePrice === planned.purchasePrice) continue;

    await tx.product.update({
      where: { id: product.id },
      data: { purchasePrice: planned.purchasePrice },
    });

    changes.push({
      productId: product.id,
      productName: product.name,
      oldPurchasePrice,
      newPurchasePrice: planned.purchasePrice,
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
