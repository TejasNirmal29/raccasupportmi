import type { IQuotation } from "./interface.mts";
import type { IQuotationSettings } from "./settings.service.mts";
import { DEFAULT_INTRO } from "./settings.service.mts";
import { formatQuotationDateFile } from "./quotation-date.mts";
import { withExportGstTotals } from "./export-gst-totals.mts";
import { DEFAULT_LINE_UOM } from "./line-item-codes.mts";

export interface QuotationLetterContent {
  companyName: string;
  introText: string;
  defaultUom: string;
}

export interface QuotationExportContext {
  quotation: IQuotation;
  settings: IQuotationSettings;
  letter: QuotationLetterContent;
  excelColumns?: {
    showPurchasePrice: boolean;
    showPurchaseTotalAmount?: boolean;
    showInternalNote: boolean;
    lineItemColumns?: string[];
  };
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ""}`.trim();
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const head = h ? `${ONES[h]} Hundred` : "";
  const tail = rest ? twoDigits(rest) : "";
  return `${head}${head && tail ? " " : ""}${tail}`.trim();
}

/** Indian numbering: crore / lakh / thousand */
export function amountInWordsInr(amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  if (rupees === 0 && paise === 0) return "Zero Rupees Only";

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const hundred = rupees % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (hundred) parts.push(threeDigits(hundred));

  let words = parts.join(" ").trim() || "Zero";
  words = `${words} Rupee${rupees === 1 ? "" : "s"}`;
  if (paise > 0) {
    words += ` and ${twoDigits(paise)} Paise`;
  }
  return `${words} Only`;
}

export function resolveLetterContent(
  settings: IQuotationSettings,
): QuotationLetterContent {
  return {
    companyName: settings.companyName?.trim() || "Racca Infotech",
    introText: settings.introText?.trim() || DEFAULT_INTRO,
    defaultUom: settings.defaultUom?.trim() || DEFAULT_LINE_UOM,
  };
}

export function buildExportContext(
  quotation: IQuotation,
  settings: IQuotationSettings,
): QuotationExportContext {
  return {
    quotation: withExportGstTotals(
      quotation,
      settings as unknown as Record<string, unknown>,
    ),
    settings,
    letter: resolveLetterContent(settings),
  };
}

export function buildExportFilename(
  customerName: string | null | undefined,
  issueDate: Date | string,
  ext: "pdf" | "xlsx",
): string {
  const safe = (customerName || "Quotation")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return `${safe} Quote ${formatQuotationDateFile(issueDate)}.${ext}`;
}

export { buildQuotationSubjectPdfFilename } from "@/lib/export-filename.mts";

export function buildPreviewQuotation(settings: IQuotationSettings): IQuotation {
  const now = new Date();
  const valid = new Date(now);
  valid.setDate(valid.getDate() + (settings.defaultValidityDays || 7));

  return {
    id: "preview",
    quoteNo: "QUO-PREVIEW",
    customerId: "preview",
    customer: {
      id: "preview",
      customerId: "CUST-PREVIEW",
      companyName: "Sample Customer Pvt Ltd",
      pocName: "Sample Contact",
      pocPhone: "9876543210",
      gstNumber: "29ABCDE1234F1Z5",
    },
    status: "DRAFT",
    issueDate: now,
    validUntil: valid,
    subtotal: 10000,
    discountTotal: 0,
    cgstAmount: 900,
    sgstAmount: 900,
    igstAmount: 0,
    taxTotal: 1800,
    grandTotal: 11800,
    placeOfSupply: settings.companyState,
    isInterState: false,
    billingCompanyName: "Sample Customer Pvt Ltd",
    billingContactName: "Sample Contact",
    billingPhone: "9876543210",
    billingAddress: "123 Sample Street",
    billingCity: "Bengaluru",
    billingState: "Karnataka",
    billingPincode: "560001",
    billingGstNumber: "29ABCDE1234F1Z5",
    shippingSameAsBilling: true,
    shippingCompanyName: "Sample Customer Pvt Ltd",
    shippingContactName: "Sample Contact",
    shippingPhone: "9876543210",
    shippingAddress: "123 Sample Street",
    shippingCity: "Bengaluru",
    shippingState: "Karnataka",
    shippingPincode: "560001",
    shippingGstNumber: "29ABCDE1234F1Z5",
    terms: settings.defaultTerms,
    termsCategory: "GENERAL",
    notes: "This is a preview quotation generated from current settings.",
    fromName: settings.signatoryName,
    fromTitle: settings.signatoryTitle,
    fromPhone: settings.companyPhone,
    fromEmail: settings.companyEmail,
    referenceNo: "REF-PREVIEW",
    currency: settings.defaultCurrency ?? "INR",
    salespersonUserId: null,
    approvedAt: null,
    approvedByUserId: null,
    sentAt: null,
    completedAt: null,
    nextFollowUpAt: null,
    closeReason: null,
    closeReasonNote: null,
    closedAt: null,
    emailSentTo: null,
    createdByUserId: null,
    createdByTechId: null,
    createdByActorName: null,
    lineItems: [
      {
        id: "preview-1",
        sortOrder: 0,
        lineType: "PRODUCT",
        productId: null,
        description: "Sample product line item",
        sku: "8471",
        uom: settings.defaultUom ?? DEFAULT_LINE_UOM,
        hsnSac: "8471",
        quantity: 1,
        unitPrice: 10000,
        purchasePrice: null,
        discountPercent: 0,
        taxableAmount: 10000,
        gstRate: 18,
        cgst: 900,
        sgst: 900,
        igst: 0,
        lineTotal: 11800,
        warrantyMonths: 12,
        warrantyNotes: null,
        internalNote: null,
      },
    ],
    createdAt: now,
    updatedAt: now,
    branchId: "preview-branch",
    gstEnabled: settings.gstEnabled !== false,
    showSkuHsn: settings.showSkuHsn === true,
    showUom: settings.showUom !== false,
    showDiscount: settings.showDiscount === true,
    pricingMode: "PER_LINE",
    combinedProductTotal: null,
    companyGstState: settings.companyGstState ?? settings.companyState ?? null,
    companyGstin: settings.companyGstin ?? null,
  };
}
