import {
  QUOTATION_PDF_LOGO_HEIGHT_PT,
  QUOTATION_PDF_LOGO_WIDTH_PT,
  LETTER_MARGIN_L,
  LETTER_MARGIN_R,
} from "../../quotation-letter-common.mts";

export const LOGO = {
  width: QUOTATION_PDF_LOGO_WIDTH_PT,
  height: QUOTATION_PDF_LOGO_HEIGHT_PT,
} as const;

export const MARGINS = {
  left: LETTER_MARGIN_L,
  right: LETTER_MARGIN_R,
} as const;

export const FOOTER_HEIGHT = 22;
export const TABLE_ROW_MIN_HEIGHT = 15;

/** Column shares; unused optional columns are added to description. */
export const INVOICE_TABLE_COL_RATIO_GST = {
  sl: 0.07,
  description: 0.3,
  hsn: 0.09,
  qty: 0.055,
  rate: 0.1,
  per: 0.05,
  disc: 0.06,
  gst: 0.055,
  amount: 0.22,
} as const;

/** @deprecated Prefer INVOICE_TABLE_COL_RATIO_GST + quoteColumnVisibility */
export const INVOICE_TABLE_COL_RATIO_NO_GST = {
  sl: 0.07,
  description: 0.355,
  hsn: 0.1,
  qty: 0.065,
  rate: 0.115,
  per: 0.055,
  disc: 0.07,
  amount: 0.17,
} as const;

/** @deprecated Prefer INVOICE_TABLE_COL_RATIO_GST / NO_GST */
export const INVOICE_TABLE_COL_RATIO = INVOICE_TABLE_COL_RATIO_GST;
