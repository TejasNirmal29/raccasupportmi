import fs from "node:fs";
import path from "node:path";
import type { QuotationExportContext } from "../interface.mts";
import { buildLetterheadFallbackLines } from "../export-dataBuilders.mts";
import {
  buildCustomerAddressLines,
  formatTermsDisplayLines,
  imageExtension,
  loadPdfEmbedImage,
  orgSetting,
  resolveLetterContent,
  resolveQuotationHeaderBannerPath,
  resolveQuotationLogoPath,
} from "../quotation-letter-common.mts";

export type ExcelLogoImage = {
  buffer: Buffer;
  extension: "png" | "jpeg";
};

export type ExcelPreparedContext = {
  context: QuotationExportContext;
  quotation: QuotationExportContext["quotation"];
  organization: QuotationExportContext["organization"];
  settings: Record<string, unknown>;
  letter: ReturnType<typeof resolveLetterContent>;
  customerLines: string[];
  orgHeaderLines: string[];
  termsText: string;
  termLines: string[];
  headerBanner: ExcelLogoImage | null;
  logo: ExcelLogoImage | null;
};

async function loadExcelImage(pathValue: string | null): Promise<ExcelLogoImage | null> {
  if (!pathValue) return null;

  const loaded = await loadPdfEmbedImage(pathValue);
  if (!loaded) return null;

  if (Buffer.isBuffer(loaded)) {
    return { buffer: loaded, extension: "png" };
  }

  const ext = path.extname(loaded).toLowerCase();
  const extension: ExcelLogoImage["extension"] =
    ext === ".jpg" || ext === ".jpeg" ? "jpeg" : imageExtension(loaded) === "jpeg" ? "jpeg" : "png";
  return { buffer: fs.readFileSync(loaded), extension };
}

export async function prepareExcelContext(
  context: QuotationExportContext,
): Promise<ExcelPreparedContext> {
  const { quotation, organization } = context;
  const settings = organization.settings ?? {};
  const letter = resolveLetterContent(context);
  const customerLines = buildCustomerAddressLines(quotation.customer);

  const [headerBanner, logo] = await Promise.all([
    loadExcelImage(resolveQuotationHeaderBannerPath(context)),
    loadExcelImage(resolveQuotationLogoPath(context)),
  ]);

  const orgHeaderLines =
    headerBanner || logo
      ? []
      : buildLetterheadFallbackLines(organization, settings);

  const termsText =
    quotation.terms?.trim() || orgSetting(settings, "quotationDefaultTerms") || "";
  const termLines = formatTermsDisplayLines(termsText);

  return {
    context,
    quotation,
    organization,
    settings,
    letter,
    customerLines,
    orgHeaderLines,
    termsText,
    termLines,
    headerBanner,
    logo,
  };
}
