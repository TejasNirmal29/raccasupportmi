/**
 * Shared quotation export currency — used by PDF and Excel.
 * Change symbol, code, or locale here; both exports stay in sync.
 */
export const QUOTATION_EXPORT_CURRENCY = {
  code: "INR",
  name: "Indian Rupee",
  symbol: "₹",
  /** Gap between symbol and formatted amount */
  symbolSpacing: " ",
  locale: "en-IN",
  fractionDigits: 2,
} as const;

/** @alias QUOTATION_EXPORT_CURRENCY — kept for PDF module imports */
export const PDF_CURRENCY = QUOTATION_EXPORT_CURRENCY;

export type QuotationExportCurrencyConfig = typeof QUOTATION_EXPORT_CURRENCY;

export function quotationCurrencyLabel(
  config: QuotationExportCurrencyConfig = QUOTATION_EXPORT_CURRENCY,
): string {
  return `${config.code} (${config.name})`;
}

/** @alias quotationCurrencyLabel */
export const pdfCurrencyLabel = quotationCurrencyLabel;

/** Formats a numeric amount for quotation PDF/Excel display. */
export function formatQuotationCurrency(
  value: number,
  config: QuotationExportCurrencyConfig = QUOTATION_EXPORT_CURRENCY,
): string {
  const formatted = Number(value).toLocaleString(config.locale, {
    minimumFractionDigits: config.fractionDigits,
    maximumFractionDigits: config.fractionDigits,
  });
  return `${config.symbol}${config.symbolSpacing}${formatted}`;
}
