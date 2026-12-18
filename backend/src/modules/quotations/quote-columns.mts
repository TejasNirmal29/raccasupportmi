export type QuoteColumnVisibility = {
  showSkuHsn: boolean;
  showUom: boolean;
  showDiscount: boolean;
  gstEnabled: boolean;
  singleTotalPricing: boolean;
  showPurchasePrice: boolean;
  showPurchaseTotalAmount?: boolean;
  showInternalNote: boolean;
  lineItemColumns?: readonly string[];
};

export const FULL_QUOTE_COLUMNS: QuoteColumnVisibility = {
  showSkuHsn: false,
  showUom: true,
  showDiscount: false,
  gstEnabled: true,
  singleTotalPricing: false,
  showPurchasePrice: false,
  showPurchaseTotalAmount: false,
  showInternalNote: false,
};

type FlagSource = {
  showSkuHsn?: boolean | null;
  showUom?: boolean | null;
  showDiscount?: boolean | null;
  gstEnabled?: boolean | null;
  pricingMode?: string | null;
  showPurchasePrice?: boolean | null;
  showPurchaseTotalAmount?: boolean | null;
  showInternalNote?: boolean | null;
};

function readFlag(source: unknown, key: string): boolean | undefined {
  if (!source || typeof source !== "object") return undefined;
  const v = (source as Record<string, unknown>)[key];
  return typeof v === "boolean" ? v : undefined;
}

function pickFlag(
  quoteVal: boolean | null | undefined,
  settingsSource: unknown,
  settingsKey: string,
  fallback = false,
): boolean {
  if (typeof quoteVal === "boolean") return quoteVal;
  const fromSettings = readFlag(settingsSource, settingsKey);
  if (typeof fromSettings === "boolean") return fromSettings;
  return fallback;
}

/** Resolve table columns. UOM is always present; SKU/HSN and discount remain optional. */
export function quoteColumnVisibility(
  quotation?: FlagSource | null,
  settings?: FlagSource | Record<string, unknown> | null,
): QuoteColumnVisibility {
  return {
    showSkuHsn: pickFlag(quotation?.showSkuHsn, settings, "showSkuHsn"),
    showUom: true,
    showDiscount: pickFlag(quotation?.showDiscount, settings, "showDiscount"),
    gstEnabled: pickFlag(quotation?.gstEnabled, settings, "gstEnabled"),
    singleTotalPricing: quotation?.pricingMode === "TOTAL",
    showPurchasePrice: pickFlag(undefined, settings, "showPurchasePrice"),
    showPurchaseTotalAmount: pickFlag(undefined, settings, "showPurchaseTotalAmount"),
    showInternalNote: pickFlag(undefined, settings, "showInternalNote"),
    lineItemColumns: Array.isArray((settings as Record<string, unknown>)?.lineItemColumns)
      ? ((settings as Record<string, unknown>).lineItemColumns as string[])
      : undefined,
  };
}

export function invoiceColumnKeys(
  vis: QuoteColumnVisibility,
): readonly string[] {
  if (vis.lineItemColumns) {
    const allowed = new Set([
      "sl",
      "description",
      "hsn",
      "qty",
      "per",
      "rate",
      "disc",
      "gst",
      "amount",
      "purchasePrice",
      "purchaseTotalAmount",
      "internalNote",
    ]);
    return vis.lineItemColumns.filter((key) => allowed.has(key));
  }
  const keys = ["sl", "description"];
  if (vis.showSkuHsn) keys.push("hsn");
  keys.push("qty");
  if (vis.showUom) keys.push("per");
  if (!vis.singleTotalPricing) keys.push("rate");
  if (vis.showDiscount) keys.push("disc");
  if (vis.gstEnabled) keys.push("gst");
  if (!vis.singleTotalPricing) keys.push("amount");
  if (vis.showPurchasePrice) keys.push("purchasePrice");
  if (vis.showPurchaseTotalAmount) keys.push("purchaseTotalAmount");
  if (vis.showInternalNote) keys.push("internalNote");
  return keys;
}

export function normalizeColumnVis(
  visOrGst: QuoteColumnVisibility | boolean = true,
): QuoteColumnVisibility {
  if (typeof visOrGst === "boolean") {
    return { ...FULL_QUOTE_COLUMNS, gstEnabled: visOrGst };
  }
  return visOrGst;
}

const COL_ALIGN: Record<string, "left" | "center" | "right"> = {
  sl: "center",
  description: "left",
  hsn: "center",
  qty: "center",
  rate: "right",
  per: "center",
  disc: "right",
  gst: "center",
  amount: "right",
  purchasePrice: "right",
  purchaseTotalAmount: "right",
};

export function invoiceColumnAligns(
  vis: QuoteColumnVisibility,
): Array<"left" | "center" | "right"> {
  return invoiceColumnKeys(vis).map((k) => COL_ALIGN[k] ?? "left");
}

const BASE_RATIO: Record<string, number> = {
  sl: 0.07,
  description: 0.3,
  hsn: 0.09,
  qty: 0.05,
  rate: 0.1,
  per: 0.06,
  disc: 0.06,
  gst: 0.055,
  amount: 0.22,
};

/** Visible column widths; dropped optional columns go to Description. */
export function invoiceTableColRatios(
  vis: QuoteColumnVisibility,
): Record<string, number> {
  const keys = invoiceColumnKeys(vis);
  const dropped = (["hsn", "per", "disc", "gst", "rate", "amount"] as const)
    .filter((k) => !keys.includes(k))
    .reduce((sum, k) => sum + (BASE_RATIO[k] ?? 0), 0);
  const raw: Record<string, number> = {};
  for (const k of keys) {
    raw[k] = (BASE_RATIO[k] ?? 0) + (k === "description" ? dropped : 0);
  }
  const total = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  const out: Record<string, number> = {};
  for (const k of keys) {
    out[k] = raw[k]! / total;
  }
  return out;
}
