import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { AppError } from "@/middlewares/error.middleware.mts";
import { istHm, istYmd, istYear } from "@/utils/istDate.mts";

/** Normalize spreadsheet header → key used for alias lookup. */
function normalizeHeader(raw: unknown): string {
  return String(raw ?? "")
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s_\-./]+/g, "")
    .toLowerCase();
}

/** Map of known header aliases → canonical field key. */
function mapHeader(
  raw: unknown,
  aliases: Record<string, string>,
): string | null {
  const key = normalizeHeader(raw);
  if (!key) return null;
  return aliases[key] ?? null;
}

/** Parsed sheet row; `__excelRow` is the 1-based Excel row number (not a column). */
export type SheetRow = Record<string, string> & { __excelRow?: string };

function cellToString(raw: unknown): string {
  if (raw == null) return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const year = istYear(raw);
    const hm = istHm(raw);
    // Excel time-only serials land near 1899/1900
    if (year < 1950) {
      return hm;
    }
    const ymd = istYmd(raw);
    if (hm === "00:00") return ymd;
    return `${ymd} ${hm}`;
  }
  if (typeof raw === "object" && raw !== null && "text" in raw) {
    return String((raw as { text?: string }).text ?? "").trim();
  }
  if (typeof raw === "object" && raw !== null && "result" in raw) {
    return String((raw as { result?: unknown }).result ?? "").trim();
  }
  return String(raw).trim();
}

function mapColumnsFromRow(
  row: ExcelJS.Row,
  aliases: Record<string, string>,
): Map<number, string> {
  const colToField = new Map<number, string>();
  row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const field = mapHeader(cell.value, aliases);
    if (field) colToField.set(colNumber, field);
  });
  return colToField;
}

/**
 * Find the header row (supports guide rows above the table).
 */
function findHeaderRow(
  ws: ExcelJS.Worksheet,
  aliases: Record<string, string>,
  minMapped = 2,
): { headerRowNumber: number; colToField: Map<number, string> } | null {
  const maxScan = Math.min(ws.rowCount || 40, 40);
  let best: { headerRowNumber: number; colToField: Map<number, string> } | null =
    null;

  for (let r = 1; r <= maxScan; r++) {
    const colToField = mapColumnsFromRow(ws.getRow(r), aliases);
    if (colToField.size < minMapped) continue;
    if (!best || colToField.size > best.colToField.size) {
      best = { headerRowNumber: r, colToField };
    }
    if (colToField.size >= 4) break;
  }
  return best;
}

/**
 * Skip the template demo row only when the first column still starts with
 * EXAMPLE (new templates). Do not skip merely because the row is italic —
 * users often overwrite the gray demo row with real data.
 */
function isTemplateSampleRow(
  row: ExcelJS.Row,
  colToField: Map<number, string>,
): boolean {
  const cols = [...colToField.keys()].sort((a, b) => a - b);
  if (!cols.length) return false;
  const first = cellToString(row.getCell(cols[0]!).value).trim();
  return /^example(\b|[-_ ]|$)/i.test(first);
}

function rowsFromWorksheet(
  ws: ExcelJS.Worksheet,
  aliases: Record<string, string>,
  headerInfo: { headerRowNumber: number; colToField: Map<number, string> },
): SheetRow[] {
  const { headerRowNumber, colToField } = headerInfo;
  const rows: SheetRow[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= headerRowNumber) return;
    if (isTemplateSampleRow(row, colToField)) return;
    const obj: SheetRow = { __excelRow: String(rowNumber) };
    let any = false;
    for (const [col, field] of colToField) {
      const text = cellToString(row.getCell(col).value);
      if (text) any = true;
      obj[field] = text;
    }
    if (any) rows.push(obj);
  });
  return rows;
}

/** Sheets that are reference/help only — never treat as data entry. */
const REFERENCE_SHEET_NAMES = new Set([
  "categories",
  "customertypes",
  "customer types",
  "instructions",
  "readme",
  "read me",
  "read_me",
  "lists",
  "reference",
  "allowed values",
  "2 categories",
  "3 customertypes",
  "3 customer types",
  "4 read me",
]);

function normalizeSheetName(name: string): string {
  return name.trim().toLowerCase().replace(/[_\s]+/g, " ");
}

/**
 * Pick the worksheet that holds import rows.
 * Prefers preferredNames, then best header match; skips reference tabs.
 */
function pickDataWorksheet(
  wb: ExcelJS.Workbook,
  aliases: Record<string, string>,
  preferredNames: string[] = [],
): {
  ws: ExcelJS.Worksheet;
  headerInfo: { headerRowNumber: number; colToField: Map<number, string> };
} {
  const preferred = preferredNames.map(normalizeSheetName);

  // 1) Exact preferred sheet names (e.g. "1_Fill_Customers", "Customers")
  for (const name of preferred) {
    const ws = wb.worksheets.find(
      (s) => normalizeSheetName(s.name) === name,
    );
    if (!ws) continue;
    const headerInfo = findHeaderRow(ws, aliases, 2);
    if (headerInfo) return { ws, headerInfo };
  }

  // 2) Score every non-reference sheet by mapped header count
  let best: {
    ws: ExcelJS.Worksheet;
    headerInfo: { headerRowNumber: number; colToField: Map<number, string> };
  } | null = null;

  for (const ws of wb.worksheets) {
    const n = normalizeSheetName(ws.name);
    if (REFERENCE_SHEET_NAMES.has(n)) continue;
    if (n.startsWith("2_") || n.startsWith("3_") || n.startsWith("4_")) {
      // Numbered reference tabs in our templates
      if (
        n.includes("categor") ||
        n.includes("type") ||
        n.includes("read") ||
        n.includes("instruction") ||
        n.includes("technician") ||
        n.includes("list")
      ) {
        continue;
      }
    }

    const headerInfo = findHeaderRow(ws, aliases, 2);
    if (!headerInfo) continue;
    if (
      !best ||
      headerInfo.colToField.size > best.headerInfo.colToField.size
    ) {
      best = { ws, headerInfo };
    }
  }

  if (best) return best;

  throw new AppError(
    "Could not find a data sheet with recognised columns. Open the first tab (Fill_…) and keep the blue header row. Do not upload the Categories / Types / Read_Me tabs alone.",
    400,
  );
}

/**
 * Parse .xlsx / .csv buffer into plain string rows.
 * Multi-tab workbooks: auto-selects the Fill / Customers / Vendors data tab.
 */
export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  filename: string,
  aliases: Record<string, string>,
  options?: { preferredSheetNames?: string[] },
): Promise<SheetRow[]> {
  const lower = filename.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
    throw new AppError("Upload an .xlsx or .csv file", 400);
  }

  const wb = new ExcelJS.Workbook();
  if (lower.endsWith(".csv")) {
    await wb.csv.read(Readable.from(buffer));
  } else {
    // ExcelJS typings expect Node Buffer; runtime accepts the upload Buffer.
    await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  }

  if (!wb.worksheets.length) {
    throw new AppError("Spreadsheet has no sheets", 400);
  }

  const preferred =
    options?.preferredSheetNames ??
    [
      "1_fill_customers",
      "1_fill_vendors",
      "fill customers",
      "fill vendors",
      "customers",
      "vendors",
      "data",
    ];

  const { ws, headerInfo } = pickDataWorksheet(wb, aliases, preferred);
  const rows = rowsFromWorksheet(ws, aliases, headerInfo);

  if (rows.length === 0) {
    throw new AppError(
      `No data rows found on sheet "${ws.name}". Put data under the blue header (replace EXAMPLE in the demo row, or add new rows below it).`,
      400,
    );
  }
  if (rows.length > 500) {
    throw new AppError("Maximum 500 rows per upload", 400);
  }
  return rows;
}

export type TemplateColumn = {
  key: string;
  header: string;
  help?: string;
  width?: number;
  sample?: string;
  required?: boolean;
  listFormula?: string;
};

export type TemplateGuide = {
  title: string;
  lines: string[];
  allowedBlocks?: Array<{
    label: string;
    values: string[];
  }>;
};

/**
 * Multi-tab template (proper order):
 *  1) Fill_*     — only tab users edit
 *  2) Categories / lists — dropdown source (read-only intent)
 *  3) Types…
 *  4) Read_Me    — instructions
 */
export async function buildTemplateWorkbook(input: {
  sheetName: string;
  columns: TemplateColumn[];
  guide?: TemplateGuide;
  instructions?: string[];
  listSheets?: Array<{
    name: string;
    columnHeader: string;
    values: string[];
  }>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Racca CRM";
  wb.created = new Date();

  const colCount = Math.max(input.columns.length, 4);

  // ── Tab 1: DATA ENTRY (must be first so Excel opens here) ─────────────────
  const ws = wb.addWorksheet(input.sheetName, {
    properties: { tabColor: { argb: "FF1E4B7A" } },
  });
  input.columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width ?? Math.max(16, c.header.length + 2);
  });

  let rowNum = 1;

  if (input.guide) {
    ws.mergeCells(rowNum, 1, rowNum, colCount);
    const titleCell = ws.getRow(rowNum).getCell(1);
    titleCell.value = input.guide.title;
    titleCell.font = { bold: true, size: 14, color: { argb: "FF0F2744" } };
    titleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFB8D4F0" },
    };
    ws.getRow(rowNum).height = 22;
    rowNum += 1;

    ws.mergeCells(rowNum, 1, rowNum, colCount);
    const tabHint = ws.getRow(rowNum).getCell(1);
    tabHint.value =
      "FILL THIS TAB ONLY → Other tabs (Categories / Types / Read_Me) are reference lists — do not paste your data there.";
    tabHint.font = { bold: true, size: 10, color: { argb: "FF9A3412" } };
    tabHint.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFFFE8D6" },
    };
    rowNum += 1;

    for (const line of input.guide.lines) {
      ws.mergeCells(rowNum, 1, rowNum, colCount);
      const cell = ws.getRow(rowNum).getCell(1);
      cell.value = line;
      cell.font = { size: 10, color: { argb: "FF1F3A5F" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFEFF5FB" },
      };
      ws.getRow(rowNum).height = 16;
      rowNum += 1;
    }

    for (const block of input.guide.allowedBlocks ?? []) {
      ws.mergeCells(rowNum, 1, rowNum, colCount);
      const labelCell = ws.getRow(rowNum).getCell(1);
      labelCell.value = block.label;
      labelCell.font = { bold: true, size: 10, color: { argb: "FF0B3D2E" } };
      labelCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFD8F0E3" },
      };
      rowNum += 1;

      const valuesText = block.values.length
        ? block.values.join("  |  ")
        : "(none — create them in Settings first)";
      ws.mergeCells(rowNum, 1, rowNum, colCount);
      const valuesCell = ws.getRow(rowNum).getCell(1);
      valuesCell.value = valuesText;
      valuesCell.font = { size: 10, color: { argb: "FF14532D" } };
      valuesCell.alignment = { wrapText: true, vertical: "top" };
      valuesCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF0FDF6" },
      };
      ws.getRow(rowNum).height = Math.min(
        60,
        16 + Math.ceil(valuesText.length / 90) * 12,
      );
      rowNum += 1;
    }

    rowNum += 1;
  }

  const helpRow = ws.getRow(rowNum);
  input.columns.forEach((c, i) => {
    const cell = helpRow.getCell(i + 1);
    const req = c.required ? "REQUIRED" : "optional";
    cell.value = c.help ? `${req}: ${c.help}` : req;
    cell.font = {
      size: 9,
      italic: true,
      color: { argb: c.required ? "FF9A3412" : "FF64748B" },
    };
    cell.alignment = { wrapText: true, vertical: "top" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: c.required ? "FFFFF1E6" : "FFF8FAFC" },
    };
  });
  helpRow.height = 36;
  rowNum += 1;

  const headerRowNumber = rowNum;
  const headerRow = ws.getRow(rowNum);
  input.columns.forEach((c, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E4B7A" },
    };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  headerRow.height = 28;
  rowNum += 1;

  const sampleRow = ws.getRow(rowNum);
  input.columns.forEach((c, i) => {
    sampleRow.getCell(i + 1).value = c.sample ?? "";
  });
  sampleRow.font = { italic: true, color: { argb: "FF64748B" } };
  rowNum += 1;

  const dataStart = rowNum;
  const dataEnd = rowNum + 49;
  for (let r = dataStart; r <= dataEnd; r++) {
    input.columns.forEach((c, i) => {
      if (!c.listFormula) return;
      ws.getCell(r, i + 1).dataValidation = {
        type: "list",
        allowBlank: !c.required,
        formulae: [c.listFormula],
        showErrorMessage: true,
        errorTitle: "Invalid value",
        error: `Pick a value from the dropdown for ${c.header}.`,
        showInputMessage: true,
        promptTitle: c.header,
        prompt: c.help || `Select ${c.key}`,
      };
    });
  }
  input.columns.forEach((c, i) => {
    if (!c.listFormula) return;
    ws.getCell(headerRowNumber + 1, i + 1).dataValidation = {
      type: "list",
      allowBlank: !c.required,
      formulae: [c.listFormula],
      showErrorMessage: true,
      errorTitle: "Invalid value",
      error: `Pick a value from the dropdown for ${c.header}.`,
    };
  });

  ws.views = [{ state: "frozen", ySplit: headerRowNumber }];

  // ── Tab 2+: reference lists (after data tab) ──────────────────────────────
  for (const list of input.listSheets ?? []) {
    const sheet = wb.addWorksheet(list.name, {
      properties: { tabColor: { argb: "FF0F766E" } },
    });
    sheet.getColumn(1).width = 36;
    sheet.addRow(["READ ONLY — pick these values via dropdown on the Fill tab"]);
    sheet.getRow(1).font = { italic: true, size: 9, color: { argb: "FF64748B" } };
    sheet.addRow([list.columnHeader]);
    sheet.getRow(2).font = { bold: true };
    sheet.getRow(2).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFD9E8F7" },
    };
    for (const v of list.values) sheet.addRow([v]);
    if (!list.values.length) {
      sheet.addRow(["(none configured — add in Settings)"]);
    }
  }

  // ── Last tab: Read_Me ─────────────────────────────────────────────────────
  if (input.instructions?.length) {
    const ins = wb.addWorksheet("4_Read_Me", {
      properties: { tabColor: { argb: "FF64748B" } },
    });
    ins.getColumn(1).width = 28;
    ins.getColumn(2).width = 14;
    ins.getColumn(3).width = 70;

    ins.mergeCells(1, 1, 1, 3);
    ins.getCell(1, 1).value = "How to use this workbook (multiple tabs)";
    ins.getCell(1, 1).font = { bold: true, size: 13 };

    const tabGuide = [
      ["Tab", "Purpose", "What you do"],
      [
        input.sheetName,
        "DATA ENTRY",
        "Put all your rows here under the blue headers",
      ],
      ...(input.listSheets || []).map((l) => [
        l.name,
        "Reference list",
        "Look up allowed names — do not add customer/vendor rows here",
      ]),
      ["4_Read_Me", "Help", "These instructions"],
    ];
    let r = 3;
    for (const row of tabGuide) {
      ins.addRow(row);
      if (r === 3) ins.getRow(r).font = { bold: true };
      r += 1;
    }

    ins.addRow([]);
    ins.addRow(["Steps"]);
    ins.getRow(ins.rowCount).font = { bold: true };
    for (const line of input.instructions) {
      ins.addRow([line]);
    }

    ins.addRow([]);
    ins.addRow(["Column", "Required?", "What to enter"]);
    ins.getRow(ins.rowCount).font = { bold: true };
    for (const c of input.columns) {
      ins.addRow([c.header, c.required ? "Yes" : "No", c.help || ""]);
    }
  }

  // Ensure data worksheet is first in tab order
  if (wb.worksheets[0]?.id !== ws.id) {
    wb.views = [];
  }
  const mover = wb as unknown as {
    moveWorksheet?: (id: number, pos: number) => void;
  };
  if (typeof mover.moveWorksheet === "function") {
    mover.moveWorksheet(ws.id, 0);
  } else {
    // Fallback: worksheets array order is creation order — data was created first above
  }

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}
