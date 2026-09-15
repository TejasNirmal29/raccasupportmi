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
  resolveQuotationLogoPath,
} from "../quotation-letter-common.mts";

export type ExcelLogoImage = {
  buffer: Buffer<ArrayBufferLike>;
  extension: "png" | "jpeg";
  width: number;
  height: number;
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
  logo: ExcelLogoImage | null;
};

function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function jpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xff || marker === 0x00) {
      offset += marker === 0xff ? 1 : 2;
      continue;
    }
    const length = buf.readUInt16BE(offset + 2);
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  return null;
}

function imageSize(
  buffer: Buffer,
  extension: ExcelLogoImage["extension"],
): { width: number; height: number } {
  const parsed = extension === "png" ? pngSize(buffer) : jpegSize(buffer);
  return parsed ?? { width: 200, height: 60 };
}

async function loadExcelImage(pathValue: string | null): Promise<ExcelLogoImage | null> {
  if (!pathValue) return null;

  const loaded = await loadPdfEmbedImage(pathValue);
  if (!loaded) return null;

  let buffer: Buffer;
  let extension: ExcelLogoImage["extension"];
  if (Buffer.isBuffer(loaded)) {
    buffer = loaded;
    extension = "png";
  } else {
    const ext = path.extname(loaded).toLowerCase();
    extension =
      ext === ".jpg" || ext === ".jpeg" ? "jpeg" : imageExtension(loaded) === "jpeg" ? "jpeg" : "png";
    try {
      buffer = await fs.promises.readFile(loaded);
    } catch {
      return null;
    }
  }
  return { buffer, extension, ...imageSize(buffer, extension) };
}

export async function prepareExcelContext(
  context: QuotationExportContext,
): Promise<ExcelPreparedContext> {
  const { quotation, organization } = context;
  const settings = organization.settings ?? {};
  const letter = resolveLetterContent(context);
  const customerLines = buildCustomerAddressLines(quotation.customer);

  const logo = await loadExcelImage(resolveQuotationLogoPath(context));

  const orgHeaderLines = logo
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
    logo,
  };
}
