import ExcelJS from "exceljs";
import type { IWarranty } from "./interface.mts";
import {
  BRAND,
  XL,
  createPdfDoc,
  collectPdfBuffer,
  drawPdfPageHeader,
  drawPdfTableHeader,
  drawPdfDataRow,
  stampPdfFooters,
  buildCsv,
  fmtDate,
  PDF_MARGIN,
} from "@/utils/exportTheme.mts";

// Excel column definitions
const XL_COLS = [
  { header: "Warranty No.", key: "warrantyNo", width: 18 },
  { header: "Status", key: "status", width: 12 },
  { header: "Customer Name", key: "customerName", width: 26 },
  { header: "Product Category", key: "productCategory", width: 18 },
  { header: "Serial Number", key: "serialNumber", width: 20 },
  { header: "Description", key: "description", width: 28 },
  { header: "Start Date", key: "startDate", width: 16 },
  { header: "Period (Years)", key: "periodYears", width: 14 },
  { header: "Period (Months)", key: "periodMonths", width: 14 },
  { header: "Expires At", key: "expiresAt", width: 16 },
  { header: "Days Remaining", key: "daysRemaining", width: 14 },
  { header: "Invoice URL", key: "invoiceUrl", width: 30 },
  { header: "Created By", key: "createdBy", width: 18 },
  { header: "Created By Type", key: "createdByType", width: 14 },
  { header: "Created At", key: "createdAt", width: 20 },
  { header: "Updated At", key: "updatedAt", width: 20 },
] as const;

const CSV_HEADERS = XL_COLS.map((c) => c.header);

const PDF_COLS = [
  { label: "Warranty No.", key: "warrantyNo", width: 110 },
  { label: "Status", key: "status", width: 70 },
  { label: "Serial", key: "serialNumber", width: 110 },
  { label: "Customer", key: "customerName", width: 140 },
  { label: "Days Left", key: "daysRemaining", width: 70 },
];

type Row = {
  warrantyNo: string;
  status: string;
  customerName: string;
  productCategory: string;
  serialNumber: string;
  description: string | null;
  startDate: string;
  periodYears: number;
  periodMonths: number;
  expiresAt: string;
  daysRemaining: number;
  invoiceUrl: string | null;
  createdBy: string;
  createdByType: string;
  createdAt: string;
  updatedAt: string;
};

function getDaysRemaining(expiresAt: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiresAt);
  exp.setHours(0, 0, 0, 0);
  const diff = Math.ceil(
    (exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
  return diff;
}

function flatten(w: IWarranty): Row {
  return {
    warrantyNo: w.warrantyNo,
    status: w.status,
    customerName: w.customer?.companyName ?? "—",
    productCategory: w.productCategory?.name ?? "—",
    serialNumber: w.serialNumber,
    description: w.description ?? "—",
    startDate: fmtDate(w.startDate),
    periodYears: w.periodYears,
    periodMonths: w.periodMonths,
    expiresAt: fmtDate(w.expiresAt),
    daysRemaining: getDaysRemaining(w.expiresAt),
    invoiceUrl: w.invoiceUrl ?? "",
    createdBy: w.createdByActorName ?? "",
    createdByType: String(w.createdByActorType ?? ""),
    createdAt: fmtDate(w.createdAt),
    updatedAt: fmtDate(w.updatedAt),
  };
}

export async function exportToExcel(warranties: IWarranty[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Field Service Management System";
  wb.created = new Date();

  const ws = wb.addWorksheet("Warranties", {
    views: [{ state: "frozen", ySplit: 2 }],
    properties: { tabColor: { argb: BRAND.primary } },
  });

  // Title
  ws.mergeCells(1, 1, 1, XL_COLS.length);
  const title = ws.getCell("A1");
  title.value = `Warranties · ${warranties.length} records · Generated ${new Date().toLocaleDateString("en-IN")}`;
  title.font = {
    bold: true,
    size: 11,
    color: { argb: BRAND.headerFg },
    name: "Calibri",
  };
  title.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: BRAND.primary },
  };
  title.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  ws.getRow(1).height = 24;

  // Columns and header row (write headers explicitly into row 2)
  ws.columns = XL_COLS.map((c) => ({ key: c.key as string, width: c.width }));
  const hRow = ws.getRow(2);
  hRow.values = XL_COLS.map((c) => c.header);
  hRow.eachCell((cell) => XL.applyHeader(cell));
  hRow.height = 22;

  const emptyRow: Row = {
    warrantyNo: "",
    status: "",
    customerName: "",
    productCategory: "",
    serialNumber: "",
    description: "",
    startDate: "",
    periodYears: 0,
    periodMonths: 0,
    expiresAt: "",
    daysRemaining: 0,
    invoiceUrl: "",
    createdBy: "",
    createdByType: "",
    createdAt: "",
    updatedAt: "",
  };
  const rows: Row[] = warranties.length ? warranties.map(flatten) : [emptyRow];

  rows.forEach((rdata, i) => {
    const r = ws.addRow(XL_COLS.map((c) => (rdata as any)[c.key]));
    r.eachCell((cell, col) => {
      XL.applyDataCell(cell, i % 2 === 1);
      const key = XL_COLS[col - 1].key;
      if (key === "daysRemaining")
        cell.alignment = { ...cell.alignment, horizontal: "center" };
      if (key === "status") {
        // emphasise status cell
        cell.font = { ...cell.font, bold: true };
      }
    });
    r.height = 18;
  });

  ws.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: 2 + rows.length, column: XL_COLS.length },
  };

  // Summary sheet
  const summary = wb.addWorksheet("Summary");
  summary.columns = [
    { header: "Metric", key: "metric", width: 30 },
    { header: "Value", key: "value", width: 20 },
  ];
  summary.getRow(1).eachCell((cell) => XL.applySummaryHeader(cell));
  const statusCounts = rows.reduce<Record<string, number>>((acc, w: any) => {
    acc[w.status] = (acc[w.status] ?? 0) + 1;
    return acc;
  }, {});
  const summaryData = [
    { metric: "Total Warranties", value: rows.length },
    { metric: "Export Generated", value: new Date().toLocaleString("en-IN") },
    ...Object.entries(statusCounts).map(([k, v]) => ({ metric: k, value: v })),
  ];
  summaryData.forEach((r, i) => {
    const rr = summary.addRow(r);
    rr.getCell(1).font = { bold: false, size: 9 };
    rr.getCell(2).font = { size: 9 };
    if (i % 2 === 0)
      rr.eachCell((c) => {
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: BRAND.altRowBg },
        };
      });
    rr.height = 17;
  });

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab as ArrayBuffer);
}

export function exportToCsv(warranties: IWarranty[]): string {
  const rows = warranties.map(flatten);
  return buildCsv(
    CSV_HEADERS,
    rows.map((r) =>
      Object.fromEntries(
        CSV_HEADERS.map((h, i) => [h, (r as any)[XL_COLS[i].key]]),
      ),
    ),
  );
}

export async function exportToPdf(warranties: IWarranty[]): Promise<Buffer> {
  const doc = createPdfDoc(true);
  const bufferPromise = collectPdfBuffer(doc);

  const pageW = doc.page.width;
  const contentW = pageW - PDF_MARGIN * 2;
  const scale = contentW / PDF_COLS.reduce((s, c) => s + c.width, 0);
  const cols = PDF_COLS.map((c) => ({
    ...c,
    width: Math.round(c.width * scale),
  }));

  function newPage(first = false) {
    if (!first) doc.addPage();
    drawPdfPageHeader(doc, "Warranties", `${warranties.length} records`);
    let y = 72;
    return drawPdfTableHeader(doc, cols as any, PDF_MARGIN, y);
  }

  let y = newPage(true);

  warranties.forEach((w, idx) => {
    if (y + 15 > doc.page.height - 60) {
      doc.addPage();
      y = newPage();
    }
    const row = flatten(w);
    y = drawPdfDataRow(
      doc,
      cols as any,
      Object.fromEntries(
        cols.map((c) => [c.key, String((row as any)[c.key] ?? "—")]),
      ),
      PDF_MARGIN,
      y,
      15,
      idx % 2 === 1,
    );
  });

  if (!warranties.length) {
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BRAND.pdf.muted)
      .text("No warranties found.", PDF_MARGIN, y + 20, {
        align: "center",
        width: contentW,
      });
  }

  stampPdfFooters(doc, "Warranties");
  doc.flushPages();
  doc.end();
  return bufferPromise;
}

const warrantyExportService = {
  exportToExcel,
  exportToCsv,
  exportToPdf,
};

export default warrantyExportService;
