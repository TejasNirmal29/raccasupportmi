/** Product master row used to build document line snapshots. */
export type ProductSnapshotSource = {
  id: string;
  name: string;
  sku?: string | null;
  description?: string | null;
  hsnSac?: string | null;
  unit?: string | null;
  unitPrice?: number | null | { toString(): string };
  purchasePrice?: number | null | { toString(): string };
  defaultGstRate?: number | null | { toString(): string };
  defaultWarrantyMonths?: number | null;
  productCategoryId?: string | null;
};

export type SnapshotKind = "quote" | "enquiry" | "po";

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function trimOrNull(v?: string | null): string | null {
  const t = v?.trim();
  return t || null;
}

function isEmptyText(v: unknown): boolean {
  return v == null || (typeof v === "string" && !v.trim());
}

function isEmptyNumber(v: unknown): boolean {
  if (v == null || v === "") return true;
  const n = typeof v === "number" ? v : Number(v);
  return !Number.isFinite(n);
}

/** First line = product name; rest = long description (quote PDF layout). */
export function joinProductNameAndDescription(
  name: string,
  description?: string | null,
): string {
  const title = name.trim();
  const specs = description?.trim() ?? "";
  if (!title) return specs;
  if (!specs) return title;
  return `${title}\n${specs}`;
}

export function productToQuoteLineSnapshot(product: ProductSnapshotSource) {
  return {
    productId: product.id,
    description: joinProductNameAndDescription(product.name, product.description),
    sku: trimOrNull(product.sku),
    hsnSac: trimOrNull(product.hsnSac),
    uom: trimOrNull(product.unit),
    unitPrice: num(product.unitPrice) ?? 0,
    gstRate: num(product.defaultGstRate) ?? 18,
    warrantyMonths: product.defaultWarrantyMonths ?? null,
  };
}

export function productToEnquiryLineSnapshot(product: ProductSnapshotSource) {
  return {
    productId: product.id,
    description: joinProductNameAndDescription(product.name, product.description),
    sku: trimOrNull(product.sku),
    hsnSac: trimOrNull(product.hsnSac),
    uom: trimOrNull(product.unit),
  };
}

export function productToPoLineSnapshot(product: ProductSnapshotSource) {
  const purchase = num(product.purchasePrice);
  const selling = num(product.unitPrice);
  return {
    productId: product.id,
    description: joinProductNameAndDescription(product.name, product.description),
    sku: trimOrNull(product.sku),
    hsnSac: trimOrNull(product.hsnSac),
    uom: trimOrNull(product.unit),
    unitPrice: purchase ?? selling ?? 0,
    gstRate: num(product.defaultGstRate) ?? 18,
    warrantyMonths: product.defaultWarrantyMonths ?? null,
  };
}

type LineWithProduct = {
  productId?: string | null;
  description?: string | null;
  sku?: string | null;
  hsnSac?: string | null;
  uom?: string | null;
  unitPrice?: number | null;
  gstRate?: number | null;
  warrantyMonths?: number | null;
};

/**
 * Fill empty snapshot fields from product master (explicit client values win).
 * Products map must already be loaded in one batch by the caller.
 */
export function applyProductSnapshots<T extends LineWithProduct>(
  lines: T[],
  productsById: Map<string, ProductSnapshotSource>,
  kind: SnapshotKind,
): T[] {
  return lines.map((line) => {
    const productId = line.productId?.trim();
    if (!productId) return line;
    const product = productsById.get(productId);
    if (!product) return line;

    const snap =
      kind === "quote"
        ? productToQuoteLineSnapshot(product)
        : kind === "enquiry"
          ? productToEnquiryLineSnapshot(product)
          : productToPoLineSnapshot(product);

    const next: T = { ...line, productId: product.id };

    if (isEmptyText(line.description) && snap.description) {
      next.description = snap.description;
    }
    if (isEmptyText(line.sku) && "sku" in snap) {
      next.sku = snap.sku;
    }
    if (isEmptyText(line.hsnSac) && "hsnSac" in snap) {
      next.hsnSac = (snap as { hsnSac?: string | null }).hsnSac ?? null;
    }
    if (isEmptyText(line.uom) && "uom" in snap) {
      next.uom = snap.uom;
    }
    if (
      kind !== "enquiry" &&
      isEmptyNumber(line.unitPrice) &&
      "unitPrice" in snap
    ) {
      next.unitPrice = (snap as { unitPrice: number }).unitPrice;
    }
    if (
      kind !== "enquiry" &&
      isEmptyNumber(line.gstRate) &&
      "gstRate" in snap
    ) {
      next.gstRate = (snap as { gstRate: number }).gstRate;
    }
    if (
      kind === "quote" &&
      line.warrantyMonths == null &&
      "warrantyMonths" in snap
    ) {
      next.warrantyMonths =
        (snap as { warrantyMonths: number | null }).warrantyMonths ?? null;
    }

    return next;
  });
}
