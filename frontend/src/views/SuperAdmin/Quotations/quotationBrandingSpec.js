/** A4 printable area — matches quotation PDF margins. */
const A4_WIDTH_PT = 595.28;
const LETTER_MARGIN_PT = 40;

export const QUOTATION_LOGO_SPEC = {
  aspectRatio: "2.5 : 1",
  pdfDisplayMm: { width: 39, height: 15 },
  recommendedUploadPx: { width: 600, height: 240 },
  formats: "PNG (transparent background preferred), JPEG, or WebP",
  maxFileMb: 2,
};

export const QUOTATION_LETTERHEAD_SPEC = {
  pageSize: "A4",
  printableWidthMm: 182,
  printableWidthIn: 7.16,
  maxDisplayHeightMm: 29, // 182mm / 6.25 = 29.12mm
  maxDisplayHeightIn: 1.14,
  aspectRatio: "6.25 : 1",
  formats: "PNG, JPEG, or WebP; stored exactly as uploaded",
  maxFileMb: 2,
  recommendedUploadPx: { width: 1600, height: 256 },
  printableWidthPt: Math.round(A4_WIDTH_PT - LETTER_MARGIN_PT * 2),
};

export const QUOTATION_FOOTER_SPEC = {
  aspectRatio: "6.25 : 1 recommended",
  recommendedUploadPx: { width: 1600, height: 256 },
  formats: "PNG, JPEG, or WebP; stored exactly as uploaded",
  maxFileMb: 2,
};
