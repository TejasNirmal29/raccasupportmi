import fs from "fs";
import path from "path";
import sharp from "sharp";
import { formatQuotationDate } from "./quotation-date.mts";
import { resolveBrandingAbsolutePath } from "./branding-upload.mts";
import type { QuotationPdfContext } from "./interface.mts";
import type { IQuotationSettings } from "./settings.service.mts";
import { DEFAULT_QUOTATION_TERMS } from "./settings.service.mts";
import type { QuotationExportContext } from "./letter-common.mts";
import { amountInWordsInr } from "./letter-common.mts";
import { GST_STATE_CODES, resolveCompanyStateFromGstCode } from "./gst-state-codes.mts";
import { DEFAULT_LINE_UOM } from "./line-item-codes.mts";
import { applyQuotationBranchAddress } from "./branch-pdf-address.mts";

export const DEFAULT_TERMS = DEFAULT_QUOTATION_TERMS;

export const LETTER_MARGIN_L = 40;
export const LETTER_MARGIN_R = 40;
/** Shared font name used for quotation letterhead + exports. */
export const LETTER_FONT = "Times New Roman";
export const LETTER_META_LEFT_SHARE = 0.52;
export const QUOTATION_PDF_LOGO_WIDTH_PT = 180;
export const QUOTATION_PDF_LOGO_HEIGHT_PT = 46;

export function orgSetting(
  settings: Record<string, unknown>,
  key: string,
): string {
  const value = settings[key];
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export function settingsToOrgRecord(
  settings: IQuotationSettings,
): Record<string, unknown> {
  const stateName =
    resolveCompanyStateFromGstCode(settings.companyGstState) ||
    settings.companyState?.trim() ||
    "";

  return {
    address: settings.companyAddress ?? "",
    city: settings.companyCity ?? "",
    pincode: settings.companyPincode ?? "",
    addressState: settings.companyState ?? "",
    stateName,
    gstin: settings.companyGstin ?? "",
    email: settings.companyEmail ?? "",
    phone: settings.companyPhone ?? "",
    pan: settings.pan ?? "",
    bankName: settings.bankName ?? "",
    bankAccount: settings.bankAccount ?? "",
    ifsc: settings.ifsc ?? "",
    bankBranch: settings.bankBranch ?? "",
    quotationDefaultTerms: settings.defaultTerms ?? "",
    bankAccounts: settings.bankAccounts ?? [],
    quotationHeaderPath: settings.letterheadPath ?? settings.headerBannerPath ?? "",
    letterheadPath: settings.letterheadPath ?? "",
    headerBannerPath: settings.headerBannerPath ?? "",
    footerImagePath: settings.footerImagePath ?? "",
    quotationLogoPath: settings.logoPath ?? "",
    quotationDefaultUom: settings.defaultUom ?? DEFAULT_LINE_UOM,
    gstEnabled: settings.gstEnabled !== false,
    showSkuHsn: settings.showSkuHsn === true,
    showUom: settings.showUom !== false,
    showDiscount: settings.showDiscount === true,
  };
}

export function toPdfContext(
  ctx: QuotationExportContext,
): QuotationPdfContext {
  const { quotation, settings } = ctx;
  const organizationSettings = applyQuotationBranchAddress(
    settingsToOrgRecord(settings),
    quotation.branch,
  );
  organizationSettings.gstin = quotation.companyGstin ?? settings.companyGstin ?? "";
  return {
    quotation,
    organization: {
      name: settings.companyName?.trim() || "Racca Infotech",
      logoUrl: settings.logoPath,
      gstState: quotation.companyGstState ?? settings.companyGstState,
      settings: organizationSettings,
    },
    excelColumns: ctx.excelColumns,
  };
}

function resolveUploadPath(relative: string | null | undefined): string | null {
  const abs = resolveBrandingAbsolutePath(relative);
  if (!abs || !fs.existsSync(abs)) return null;
  return abs;
}

export function resolveStoredImagePath(
  settings: Record<string, unknown>,
  key: string,
): string | null {
  return resolveUploadPath(orgSetting(settings, key));
}

export function resolveQuotationLogoPath(
  context: QuotationPdfContext,
): string | null {
  const fromOrg = resolveUploadPath(context.organization.logoUrl);
  if (fromOrg) return fromOrg;
  const settings = context.organization.settings ?? {};
  return resolveStoredImagePath(settings, "quotationLogoPath");
}

export function resolveQuotationHeaderBannerPath(
  context: QuotationPdfContext,
): string | null {
  const settings = context.organization.settings ?? {};
  return (
    resolveStoredImagePath(settings, "quotationHeaderPath") ||
    resolveStoredImagePath(settings, "letterheadPath") ||
    resolveStoredImagePath(settings, "headerBannerPath")
  );
}

export async function loadPdfEmbedImage(
  filePath: string,
): Promise<Buffer | string | null> {
  try {
    if (!fs.existsSync(filePath)) return null;

    const ext = path.extname(filePath).toLowerCase();
    if (ext === ".webp" || ext === ".gif" || ext === ".avif") {
      // PDFKit cannot embed these formats directly. Convert losslessly without
      // PNG compression; the original uploaded file remains untouched on disk.
      return await sharp(filePath)
        .png({ compressionLevel: 0, adaptiveFiltering: false })
        .toBuffer();
    }

    // PNG and JPEG are passed directly to PDFKit with no image processing.
    return filePath;
  } catch {
    return null;
  }
}

/** Returns the preferred image extension for ExcelJS embedding. */
export function imageExtension(
  filePath: string,
): "png" | "jpeg" | "gif" {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "jpeg";
  if (ext === ".gif") return "gif";
  return "png";
}

export function formatQuoteDate(date: Date | string): string {
  return formatQuotationDate(date);
}

export function formatTableNumber(value: number): string {
  const n = Number(value);
  if (Number.isInteger(n) || Math.abs(n - Math.round(n)) < 0.001) {
    return String(Math.round(n));
  }
  return n.toFixed(2);
}

/** Canonical amount-in-words for PDF and Excel exports. */
export function formatInrAmountInWords(value: number): string {
  return amountInWordsInr(value);
}

export function resolveGstStateName(
  stateCode: string | null | undefined,
  settings: Record<string, unknown>,
): string {
  const fromCode = resolveCompanyStateFromGstCode(stateCode);
  if (fromCode) return fromCode;

  const configured = orgSetting(settings, "stateName");
  if (configured) return configured;

  return "";
}

export function buildCustomerAddressLines(customer: {
  companyName: string;
  pocName: string;
  address?: string | null;
  city?: string | null;
  pincode?: string | null;
  state?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
}): string[] {
  const lines: string[] = [customer.companyName, customer.pocName];
  if (customer.address?.trim()) lines.push(customer.address.trim());
  const locality = [customer.city, customer.pincode, customer.state]
    .filter((part) => part?.trim())
    .join(", ");
  if (locality) lines.push(locality);
  lines.push("India");
  if (customer.gstNumber?.trim()) {
    lines.push(`GSTIN: ${customer.gstNumber.trim()}`);
  }
  if (customer.panNumber?.trim()) {
    lines.push(`PAN No: ${customer.panNumber.trim()}`);
  }
  return lines;
}

export function lineItemTitle(description: string): string {
  const first = description.split(/\r?\n/).find((line) => line.trim());
  return first?.trim() ?? description.trim();
}

export function lineItemDetailLines(description: string): string[] {
  const lines = description
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 1 ? lines.slice(1) : [];
}

function looksLikeHtml(text: string): boolean {
  return /<[a-z][\s\S]*>/i.test(text);
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function htmlToPlainText(html: string): string {
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*/gi, "\n\n")
    .replace(/<p[^>]*>/gi, "")
    .replace(/<\/li>\s*/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/?ol[^>]*>/gi, "\n")
    .replace(/<\/?ul[^>]*>/gi, "\n")
    .replace(/<h[1-6][^>]*>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeHtmlEntities(text)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function normalizeNoteLines(terms: string | null | undefined): string[] {
  const raw = (terms?.trim() || DEFAULT_TERMS).split(/\r?\n/);
  const lines: string[] = [];
  for (const line of raw) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^\d+[\.\):\-]\s*/.test(trimmed)) {
      lines.push(trimmed.replace(/^(\d+)[\.\):\-]\s*/, "$1 "));
    } else {
      lines.push(`${lines.length + 1} ${trimmed}`);
    }
  }
  return lines;
}

export function formatTermsForPdf(terms: string | null | undefined): string[] {
  const raw = (terms?.trim() || DEFAULT_TERMS).trim();
  const text = looksLikeHtml(raw) ? htmlToPlainText(raw) : raw;
  if (/^\d+[\.\):\-]\s/m.test(text)) {
    return normalizeNoteLines(text);
  }
  const paragraphs = text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length > 1) return paragraphs;
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

export function formatTermsDisplayLines(
  terms: string | null | undefined,
): string[] {
  return formatTermsForPdf(terms);
}

export function letterContentWidth(pageWidth: number): number {
  return pageWidth - LETTER_MARGIN_L - LETTER_MARGIN_R;
}

export function resolveLetterContent(context: QuotationPdfContext) {
  const { quotation, organization } = context;
  const settings = organization.settings ?? {};

  return {
    footerPath: resolveStoredImagePath(settings, "footerImagePath"),
    defaultUom: orgSetting(settings, "quotationDefaultUom") || DEFAULT_LINE_UOM,
    subject:
      quotation.notes?.trim() ||
      `Quotation for ${quotation.customer.companyName}`,
  };
}
