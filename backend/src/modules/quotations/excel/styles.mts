import type ExcelJS from "exceljs";

/** Native Excel look — Calibri, not letter/PDF typography. */
export const EXCEL_FONT = "Calibri";
export const COL_LAST_GST = 9;
export const COL_LAST_NO_GST = 8;
/** @deprecated Prefer COL_LAST_GST / COL_LAST_NO_GST */
export const COL_LAST = COL_LAST_GST;

export const FILL_HEADER = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FF4472C4" },
};

export const FILL_SECTION = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FFD6DCE4" },
};

export const FILL_STRIPE = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FFF2F2F2" },
};

export const FILL_TOTAL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FFE2EFDA" },
};

const BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFB4B4B4" } },
  left: { style: "thin", color: { argb: "FFB4B4B4" } },
  bottom: { style: "thin", color: { argb: "FFB4B4B4" } },
  right: { style: "thin", color: { argb: "FFB4B4B4" } },
};

export function cellFont(
  bold = false,
  size = 11,
  color = "FF000000",
): Partial<ExcelJS.Font> {
  return { name: EXCEL_FONT, bold, size, color: { argb: color } };
}

export function applyBorder(row: ExcelJS.Row, fromCol: number, toCol: number): void {
  for (let c = fromCol; c <= toCol; c++) {
    row.getCell(c).border = { ...BORDER };
  }
}

export function applyRangeBorder(
  ws: ExcelJS.Worksheet,
  fromRow: number,
  toRow: number,
  fromCol: number,
  toCol: number,
): void {
  for (let r = fromRow; r <= toRow; r++) {
    applyBorder(ws.getRow(r), fromCol, toCol);
  }
}
