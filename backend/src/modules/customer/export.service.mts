// src/modules/customer/export.service.mts
import ExcelJS from "exceljs";
import type { ICustomer } from "./interface.mts";
import {
  BRAND, XL,
  createPdfDoc, collectPdfBuffer,
  drawPdfPageHeader, drawPdfTableHeader, drawPdfDataRow,
  drawPdfKvSection, stampPdfFooters, drawPdfStatPill,
  buildCsv, fmtDate, pct, PDF_MARGIN,
} from "@/utils/exportTheme.mts";

// ── Column definitions ────────────────────────────────────────────────────────
const XL_COLS = [
  { header: "Customer ID",       key: "customerId",        width: 14 },
  { header: "Company Name",      key: "companyName",       width: 26 },
  { header: "POC Name",          key: "pocName",           width: 18 },
  { header: "POC Phone",         key: "pocPhone",          width: 16 },
  { header: "POC Email",         key: "pocEmail",          width: 28 },
  { header: "City",              key: "city",              width: 14 },
  { header: "Address",           key: "address",           width: 30 },
  { header: "Google Maps",       key: "gmapLink",          width: 22 },
  { header: "GST Number",        key: "gstNumber",         width: 20 },
  { header: "Category",          key: "category",          width: 18 },
  { header: "Customer Type",     key: "customerType",      width: 18 },
  { header: "Product Categories",key: "productCategories", width: 26 },
  { header: "Total Tickets",     key: "totalTickets",      width: 14 },
  { header: "Portal Enabled",    key: "portalEnabled",     width: 14 },
  { header: "Is Active",         key: "isActive",          width: 12 },
  { header: "Created At",        key: "createdAt",         width: 22 },
  { header: "Updated At",        key: "updatedAt",         width: 22 },
] as const;

type Row = { [K in typeof XL_COLS[number]["key"]]: string | number };

const PDF_COLS = [
  { label: "ID",           key: "customerId",    width: 70,  align: "left"  },
  { label: "Company",      key: "companyName",   width: 140, align: "left"  },
  { label: "POC",          key: "pocName",       width: 100, align: "left"  },
  { label: "Phone",        key: "pocPhone",      width: 90,  align: "left"  },
  { label: "City",         key: "city",          width: 80,  align: "left"  },
  { label: "Category",     key: "category",      width: 90,  align: "left"  },
  { label: "Type",         key: "customerType",  width: 80,  align: "left"  },
  { label: "Tickets",      key: "totalTickets",  width: 55,  align: "center"},
  { label: "Active",       key: "isActive",      width: 48,  align: "center"},
] as const;

const CSV_HEADERS = XL_COLS.map((c) => c.header);

// ── Flatten ───────────────────────────────────────────────────────────────────
function flatten(c: ICustomer): Row {
  return {
    customerId:        c.customerId,
    companyName:       c.companyName,
    pocName:           c.pocName,
    pocPhone:          c.pocPhone,
    pocEmail:          c.pocEmail,
    city:              c.city,
    address:           c.address ?? "—",
    gmapLink:          c.gmapLink ?? "—",
    gstNumber:         c.gstNumber ?? "—",
    category:          c.category.name,
    customerType:      c.customerType.name,
    productCategories: c.productCategories.map((p) => p.name).join("; ") || "—",
    totalTickets:      c.totalTickets,
    portalEnabled:     c.portalEnabled ? "Yes" : "No",
    isActive:          c.isActive ? "Yes" : "No",
    createdAt:         fmtDate(c.createdAt),
    updatedAt:         fmtDate(c.updatedAt),
  };
}

// ── Excel ─────────────────────────────────────────────────────────────────────
export async function exportCustomersToExcel(customers: ICustomer[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Field Service Management System";
  wb.created = new Date();

  // ── Sheet 1: Data ──────────────────────────────────────────────────────────
  const ws = wb.addWorksheet("Customers", {
    views: [{ state: "frozen", ySplit: 2 }],
    properties: { tabColor: { argb: BRAND.primary } },
  });

  // Title row
  ws.mergeCells(1, 1, 1, XL_COLS.length);
  const titleCell = ws.getCell("A1");
  titleCell.value = `Customer Directory  ·  ${customers.length} records  ·  Generated ${new Date().toLocaleDateString("en-IN")}`;
  titleCell.font = { bold: true, size: 11, color: { argb: BRAND.headerFg }, name: "Calibri" };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND.primary } };
  titleCell.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  ws.getRow(1).height = 24;

  // Column header row
  ws.columns = XL_COLS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  const hRow = ws.getRow(2);
  hRow.values = XL_COLS.map((c) => c.header);
  hRow.eachCell((cell) => XL.applyHeader(cell));
  hRow.height = 22;

  // Data rows
  const rows = customers.length ? customers.map(flatten) : [Object.fromEntries(XL_COLS.map((c) => [c.key, ""])) as Row];
  rows.forEach((row, i) => {
    const r = ws.addRow(XL_COLS.map((c) => row[c.key]));
    r.eachCell((cell, col) => {
      XL.applyDataCell(cell, i % 2 === 1);
      // Highlight active / inactive
      if (XL_COLS[col - 1]?.key === "isActive") {
        cell.font = { ...cell.font, bold: true, color: { argb: row.isActive === "Yes" ? BRAND.done : BRAND.danger } };
      }
      if (XL_COLS[col - 1]?.key === "totalTickets") {
        cell.alignment = { ...cell.alignment, horizontal: "center" };
      }
    });
    r.height = 18;
  });

  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: XL_COLS.length } };

  // ── Sheet 2: Summary ───────────────────────────────────────────────────────
  const ss = wb.addWorksheet("Summary", {
    properties: { tabColor: { argb: BRAND.headerBg } },
  });
  ss.columns = [
    { header: "Metric", key: "metric", width: 32 },
    { header: "Value",  key: "value",  width: 24 },
  ];

  const ssH = ss.getRow(1);
  ssH.eachCell((c) => XL.applySummaryHeader(c));
  ssH.height = 22;

  // Counts
  const active = customers.filter((c) => c.isActive).length;
  const byCategory = customers.reduce<Record<string, number>>((acc, c) => {
    acc[c.category.name] = (acc[c.category.name] ?? 0) + 1;
    return acc;
  }, {});
  const byType = customers.reduce<Record<string, number>>((acc, c) => {
    acc[c.customerType.name] = (acc[c.customerType.name] ?? 0) + 1;
    return acc;
  }, {});
  const byCity = customers.reduce<Record<string, number>>((acc, c) => {
    acc[c.city] = (acc[c.city] ?? 0) + 1;
    return acc;
  }, {});

  const summaryRows: { metric: string; value: string | number }[] = [
    { metric: "Total Customers",  value: customers.length },
    { metric: "Active",           value: active },
    { metric: "Inactive",         value: customers.length - active },
    { metric: "Portal Enabled",   value: customers.filter((c) => c.portalEnabled).length },
    { metric: "Export Generated", value: new Date().toLocaleString("en-IN") },
    { metric: "", value: "" },
    { metric: "── By Category ──", value: "" },
    ...Object.entries(byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ metric: `  ${k}`, value: v })),
    { metric: "", value: "" },
    { metric: "── By Customer Type ──", value: "" },
    ...Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ metric: `  ${k}`, value: v })),
    { metric: "", value: "" },
    { metric: "── By City ──", value: "" },
    ...Object.entries(byCity).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => ({ metric: `  ${k}`, value: v })),
  ];

  summaryRows.forEach((row, i) => {
    const r = ss.addRow(row);
    const isSectionHeader = String(row.metric).startsWith("──");
    r.getCell(1).font = { bold: isSectionHeader, size: 9, name: "Calibri", color: { argb: isSectionHeader ? BRAND.primary : "000000" } };
    r.getCell(2).font = { size: 9, name: "Calibri" };
    if (!isSectionHeader && row.metric && i % 2 === 0) {
      r.eachCell((c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND.altRowBg } };
      });
    }
    r.height = 17;
  });

  return wb.xlsx.writeBuffer().then((ab) => Buffer.from(ab));
}

// ── CSV ───────────────────────────────────────────────────────────────────────
export function exportCustomersToCsv(customers: ICustomer[]): string {
  return buildCsv(CSV_HEADERS, customers.map(flatten) as unknown as Record<string, unknown>[]);
}

// ── PDF ───────────────────────────────────────────────────────────────────────
export async function exportCustomersToPdf(customers: ICustomer[]): Promise<Buffer> {
  const doc = createPdfDoc(true); // landscape
  const bufferPromise = collectPdfBuffer(doc);

  const pageW = doc.page.width;
  const contentW = pageW - PDF_MARGIN * 2;
  const scale = contentW / PDF_COLS.reduce((s, c) => s + c.width, 0);
  const cols = PDF_COLS.map((c) => ({ ...c, width: Math.round(c.width * scale) }));

  let y = 0;

  function newPage(first = false) {
    if (!first) doc.addPage();
    drawPdfPageHeader(
      doc,
      "Customer Directory",
      `${customers.length} customers  ·  All active filters applied`,
    );
    y = 72;
    y = drawPdfTableHeader(doc, cols, PDF_MARGIN, y);
  }

  // ── Page 1: Summary stats ─────────────────────────────────────────────────
  newPage(true);

  const active = customers.filter((c) => c.isActive).length;
  const portalEnabled = customers.filter((c) => c.portalEnabled).length;

  const pills = [
    { label: "Total Customers", value: String(customers.length), color: BRAND.pdf.primary },
    { label: "Active",          value: String(active),           color: BRAND.pdf.done },
    { label: "Inactive",        value: String(customers.length - active), color: BRAND.pdf.pending },
    { label: "Portal Enabled",  value: String(portalEnabled),   color: BRAND.pdf.partial },
  ];

  const pillW = 128;
  const pillGap = 16;
  const pillStartX = PDF_MARGIN;
  pills.forEach((p, i) => {
    drawPdfStatPill(doc, p.label, p.value, p.color, pillStartX + i * (pillW + pillGap), y + 8, pillW, 52);
  });
  y += 84;

  // Category breakdown table on summary page
  const byCategory = customers.reduce<Record<string, { total: number; active: number }>>((acc, c) => {
    if (!acc[c.category.name]) acc[c.category.name] = { total: 0, active: 0 };
    acc[c.category.name].total++;
    if (c.isActive) acc[c.category.name].active++;
    return acc;
  }, {});

  doc.font("Helvetica-Bold").fontSize(9).fillColor(BRAND.pdf.text).text("Category Summary", PDF_MARGIN, y + 4);
  y += 18;

  const catCols = [
    { label: "Category",  key: "cat",    width: 200, align: "left"  as const },
    { label: "Customers", key: "total",  width: 90,  align: "center" as const },
    { label: "Active",    key: "active", width: 90,  align: "center" as const },
    { label: "Inactive",  key: "inactive",width: 90, align: "center" as const },
  ];
  y = drawPdfTableHeader(doc, catCols, PDF_MARGIN, y);
  Object.entries(byCategory).sort((a, b) => b[1].total - a[1].total).forEach(([cat, s], i) => {
    y = drawPdfDataRow(
      doc, catCols,
      { cat, total: String(s.total), active: String(s.active), inactive: String(s.total - s.active) },
      PDF_MARGIN, y, 15, i % 2 === 1,
    );
  });

  // ── Data pages ────────────────────────────────────────────────────────────
  doc.addPage();
  newPage(false);

  customers.forEach((customer, idx) => {
    if (y + 15 > doc.page.height - 30) {
      doc.addPage();
      newPage();
    }
    const row = flatten(customer);
    y = drawPdfDataRow(
      doc, cols,
      Object.fromEntries(cols.map((c) => [c.key, String(row[c.key as keyof Row] ?? "—")])),
      PDF_MARGIN, y, 15, idx % 2 === 1,
    );
  });

  if (!customers.length) {
    doc.font("Helvetica").fontSize(10).fillColor(BRAND.pdf.muted)
      .text("No customers found.", PDF_MARGIN, y + 20, { align: "center", width: contentW });
  }

  stampPdfFooters(doc, "Customer Directory");
  doc.flushPages();
  doc.end();
  return bufferPromise;
}
