// src/modules/reports/export.service.mts
import ExcelJS from "exceljs";
import type {
  LeaderboardEntry,
  SiteOverviewReport,
  TechnicianDetailReport,
  OverviewReport,
} from "./interface.mts";
import {
  BRAND,
  XL,
  createPdfDoc,
  collectPdfBuffer,
  drawPdfPageHeader,
  drawPdfTableHeader,
  drawPdfDataRow,
  drawPdfKvSection,
  stampPdfFooters,
  drawPdfStatPill,
  buildCsv,
  fmtDate,
  pct,
  PDF_MARGIN,
} from "@/utils/exportTheme.mts";

// ─────────────────────────────────────────────────────────────────────────────
// SHARED EXCEL WORKBOOK HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function makeWb(sheetName: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Field Service Management System";
  wb.created = new Date();
  return wb;
}

function addTitleRow(ws: ExcelJS.Worksheet, title: string, colCount: number) {
  ws.mergeCells(1, 1, 1, colCount);
  const cell = ws.getCell("A1");
  cell.value = title;
  cell.font = {
    bold: true,
    size: 11,
    color: { argb: BRAND.headerFg },
    name: "Calibri",
  };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: BRAND.primary },
  };
  cell.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  ws.getRow(1).height = 24;
}

function addHeaderRow(
  ws: ExcelJS.Worksheet,
  headers: string[],
  rowNum: number,
): void {
  const row = ws.getRow(rowNum);
  row.values = headers;
  row.eachCell((c) => XL.applyHeader(c));
  row.height = 22;
}

function addSummarySheet(
  wb: ExcelJS.Workbook,
  rows: { metric: string; value: string | number }[],
  sheetName = "Summary",
): void {
  const ws = wb.addWorksheet(sheetName, {
    properties: { tabColor: { argb: BRAND.primary } },
  });
  ws.columns = [
    { header: "Metric", key: "metric", width: 34 },
    { header: "Value", key: "value", width: 22 },
  ];
  addTitleRow(ws, sheetName, 2);
  addHeaderRow(ws, ["Metric", "Value"], 2);
  rows.forEach((row, index) => {
    const excelRow = ws.addRow(row);
    excelRow.eachCell((cell) => XL.applyDataCell(cell, index % 2 === 1));
    excelRow.height = 18;
  });
}

// OVERVIEW
// ─────────────────────────────────────────────────────────────────────────────
export async function exportOverviewToExcel(
  report: OverviewReport,
): Promise<Buffer> {
  const wb = makeWb("Overview");
  const ws = wb.addWorksheet("Overview KPIs", {
    properties: { tabColor: { argb: BRAND.primary } },
  });
  ws.columns = [
    { header: "Metric", key: "metric", width: 36 },
    { header: "Value", key: "value", width: 24 },
  ];

  addTitleRow(
    ws,
    `Overview Dashboard Report  ·  ${new Date().toLocaleDateString("en-IN")}`,
    2,
  );

  const header = ws.getRow(2);
  header.values = ["Metric", "Value"];
  header.eachCell((c) => XL.applyHeader(c));
  header.height = 22;

  const kpiRows = [
    { metric: "── Ticket Summary ──", value: "" },
    { metric: "Total Tickets", value: report.kpis.totalTickets },
    { metric: "Pending", value: report.kpis.pending },
    { metric: "In Progress", value: report.kpis.partialDone },
    { metric: "Completed", value: report.kpis.done },
    { metric: "Completion Rate", value: pct(report.kpis.completionRate) },
    { metric: "", value: "" },
    { metric: "── Workforce ──", value: "" },
    { metric: "Active Technicians", value: report.kpis.activeTechnicians },
    { metric: "Total Technicians", value: report.kpis.totalTechnicians },
    { metric: "Active Customers", value: report.kpis.activeCustomers },
    { metric: "Total Customers", value: report.kpis.totalCustomers },
    { metric: "", value: "" },
    { metric: "Generated At", value: new Date().toLocaleString("en-IN") },
  ];

  kpiRows.forEach((row, i) => {
    const r = ws.addRow(row);
    const isSec = String(row.metric).startsWith("──");
    r.getCell(1).font = {
      bold: isSec,
      size: 9,
      name: "Calibri",
      color: { argb: isSec ? BRAND.primary : "000000" },
    };
    r.getCell(2).font = { bold: !isSec && !!row.metric, size: 9, name: "Calibri" };
    if (!isSec && row.metric && i % 2 === 0) {
      r.eachCell((c) => {
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: BRAND.altRowBg },
        };
      });
    }
    r.height = 18;
  });

  if ((report as any).byCategory?.length) {
    const cs = wb.addWorksheet("By Category");
    cs.columns = [
      { header: "Category", key: "categoryName", width: 28 },
      { header: "Total", key: "total", width: 12 },
      { header: "Done", key: "done", width: 12 },
      { header: "Pending", key: "pending", width: 12 },
      { header: "Rate", key: "completionRate", width: 14 },
    ];
    addTitleRow(cs, "Tickets by Category", 5);
    const ch = cs.getRow(2);
    ch.values = ["Category", "Total", "Done", "Pending", "Rate"];
    ch.eachCell((c) => XL.applyHeader(c));
    ch.height = 22;
    (report as any).byCategory.forEach((row: any, i: number) => {
      const pending = (row.total ?? 0) - (row.done ?? 0);
      const completionRate = row.total ? Math.round((row.done / row.total) * 100) : 0;
      const r = cs.addRow({
        ...row,
        pending,
        completionRate: pct(completionRate),
      });
      r.eachCell((c) => XL.applyDataCell(c, i % 2 === 1));
      r.height = 18;
    });
  }

  return wb.xlsx.writeBuffer().then((ab) => Buffer.from(ab));
}

export function exportOverviewToCsv(report: OverviewReport): string {
  const rows = [
    { Metric: "Total Tickets", Value: report.kpis.totalTickets },
    { Metric: "Pending", Value: report.kpis.pending },
    { Metric: "In Progress", Value: report.kpis.partialDone },
    { Metric: "Completed", Value: report.kpis.done },
    { Metric: "Completion Rate", Value: pct(report.kpis.completionRate) },
    { Metric: "Active Technicians", Value: report.kpis.activeTechnicians },
    { Metric: "Total Technicians", Value: report.kpis.totalTechnicians },
    { Metric: "Active Customers", Value: report.kpis.activeCustomers },
    { Metric: "Total Customers", Value: report.kpis.totalCustomers },
    { Metric: "Generated", Value: new Date().toLocaleString("en-IN") },
  ];
  return buildCsv(["Metric", "Value"], rows as Record<string, unknown>[]);
}

export async function exportOverviewToPdf(
  report: OverviewReport,
): Promise<Buffer> {
  const doc = createPdfDoc(false);
  const p = collectPdfBuffer(doc);
  const contentW = doc.page.width - PDF_MARGIN * 2;

  drawPdfPageHeader(
    doc,
    "Overview Dashboard",
    `Period report  ·  ${new Date().toLocaleDateString("en-IN")}`,
  );
  let y = 72;

  const pills = [
    { label: "Total Tickets", value: String(report.kpis.totalTickets), color: BRAND.pdf.primary },
    { label: "Completed", value: String(report.kpis.done), color: BRAND.pdf.done },
    { label: "Pending", value: String(report.kpis.pending), color: BRAND.pdf.pending },
    { label: "In Progress", value: String(report.kpis.partialDone), color: BRAND.pdf.partial },
  ];
  const pillW = Math.floor((contentW - 16 * 3) / 4);
  pills.forEach((p2, i) => drawPdfStatPill(doc, p2.label, p2.value, p2.color, PDF_MARGIN + i * (pillW + 16), y, pillW, 56));
  y += 72;

  doc.rect(PDF_MARGIN, y, contentW, 28).fill(BRAND.pdf.lightGray);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(BRAND.pdf.muted)
    .text("Completion Rate", PDF_MARGIN + 12, y + 8, { lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(14).fillColor(BRAND.pdf.primary)
    .text(`${report.kpis.completionRate}%`, PDF_MARGIN + 130, y + 4, { lineBreak: false });
  y += 40;

  doc.font("Helvetica-Bold").fontSize(9).fillColor(BRAND.pdf.text).text("Workforce", PDF_MARGIN, y + 4);
  y += 18;
  y = drawPdfKvSection(doc, [
    { label: "Active Technicians", value: `${report.kpis.activeTechnicians} of ${report.kpis.totalTechnicians}` },
    { label: "Active Customers", value: `${report.kpis.activeCustomers} of ${report.kpis.totalCustomers}` },
  ], PDF_MARGIN, y, contentW / 2);
  y += 12;

  if ((report as any).byCategory?.length) {
    doc.font("Helvetica-Bold").fontSize(9).fillColor(BRAND.pdf.text).text("By Category", PDF_MARGIN, y + 4);
    y += 18;
    const catCols = [
      { label: "Category", key: "categoryName", width: 180, align: "left" as const },
      { label: "Total", key: "total", width: 70, align: "center" as const },
      { label: "Done", key: "done", width: 70, align: "center" as const },
      { label: "Pending", key: "pending", width: 70, align: "center" as const },
      { label: "Completion Rate", key: "completionRate", width: 90, align: "center" as const },
    ];
    const scale = contentW / catCols.reduce((s, c) => s + c.width, 0);
    const scaledCatCols = catCols.map((c) => ({ ...c, width: Math.round(c.width * scale) }));
    y = drawPdfTableHeader(doc, scaledCatCols, PDF_MARGIN, y);
    (report as any).byCategory.forEach((row: any, i: number) => {
      if (y + 15 > doc.page.height - 30) {
        doc.addPage();
        drawPdfPageHeader(doc, "Overview Dashboard", "By Category (continued)");
        y = 72;
        y = drawPdfTableHeader(doc, scaledCatCols, PDF_MARGIN, y);
      }
      const pending = (row.total ?? 0) - (row.done ?? 0);
      const completionRate = row.total ? Math.round((row.done / row.total) * 100) : 0;
      y = drawPdfDataRow(doc, scaledCatCols, {
        categoryName: row.categoryName,
        total: String(row.total),
        done: String(row.done),
        pending: String(pending),
        completionRate: pct(completionRate),
      }, PDF_MARGIN, y, 15, i % 2 === 1);
    });
  }

  stampPdfFooters(doc, "Overview Report");
  doc.flushPages();
  doc.end();
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────
// LEADERBOARD
// ─────────────────────────────────────────────────────────────────────────────
const LB_COLS = [
  { header: "Rank", key: "rank", width: 8 },
  { header: "Tech ID", key: "techId", width: 12 },
  { header: "Full Name", key: "fullName", width: 22 },
  { header: "City", key: "city", width: 14 },
  { header: "Total Calls", key: "totalCalls", width: 12 },
  { header: "Done", key: "done", width: 10 },
  { header: "Pending", key: "pending", width: 10 },
  { header: "Partial Done", key: "partialDone", width: 12 },
  { header: "Completion Rate", key: "completionRate", width: 16 },
  { header: "Avg Hours", key: "avgHoursWorked", width: 12 },
  { header: "Days Worked", key: "daysWorked", width: 12 },
] as const;

type LbRow = { [K in (typeof LB_COLS)[number]["key"]]: string | number };

function flattenLb(e: LeaderboardEntry): LbRow {
  return {
    rank: e.rank,
    techId: e.techId,
    fullName: e.fullName,
    city: e.city,
    totalCalls: e.totalCalls,
    done: e.done,
    pending: e.pending,
    partialDone: e.partialDone,
    completionRate: pct(e.completionRate),
    avgHoursWorked: e.avgHoursWorked ?? "—",
    daysWorked: e.daysWorked,
  };
}

export async function exportLeaderboardToExcel(
  data: LeaderboardEntry[],
): Promise<Buffer> {
  const wb = makeWb("Leaderboard");
  const ws = wb.addWorksheet("Leaderboard", {
    views: [{ state: "frozen", ySplit: 2 }],
    properties: { tabColor: { argb: BRAND.primary } },
  });

  addTitleRow(
    ws,
    `Technician Leaderboard  ·  ${data.length} technicians  ·  ${new Date().toLocaleDateString("en-IN")}`,
    LB_COLS.length,
  );
  ws.columns = LB_COLS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));
  const hRow = ws.getRow(2);
  hRow.values = LB_COLS.map((c) => c.header);
  hRow.eachCell((c) => XL.applyHeader(c));
  hRow.height = 22;

  const rows = data.length ? data.map(flattenLb) : [];
  rows.forEach((row, i) => {
    const r = ws.addRow(LB_COLS.map((c) => row[c.key]));
    r.eachCell((cell, col) => {
      XL.applyDataCell(cell, i % 2 === 1);
      // Gold / silver / bronze for top 3
      if (col === 1 && typeof row.rank === "number") {
        if (row.rank === 1)
          cell.font = { ...cell.font, bold: true, color: { argb: "B45309" } }; // gold
        if (row.rank === 2)
          cell.font = { ...cell.font, bold: true, color: { argb: "6B7280" } }; // silver
        if (row.rank === 3)
          cell.font = { ...cell.font, bold: true, color: { argb: "92400E" } }; // bronze
      }
    });
    r.height = 18;
  });

  ws.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: 2, column: LB_COLS.length },
  };

  addSummarySheet(wb, [
    { metric: "Total Technicians", value: data.length },
    {
      metric: "Total Calls",
      value: data.reduce((s, e) => s + e.totalCalls, 0),
    },
    { metric: "Total Done", value: data.reduce((s, e) => s + e.done, 0) },
    { metric: "Generated", value: new Date().toLocaleString("en-IN") },
  ]);

  return wb.xlsx.writeBuffer().then((ab) => Buffer.from(ab));
}

export function exportLeaderboardToCsv(data: LeaderboardEntry[]): string {
  return buildCsv(
    LB_COLS.map((c) => c.header),
    data.map(flattenLb) as unknown as Record<string, unknown>[],
  );
}

export async function exportLeaderboardToPdf(
  data: LeaderboardEntry[],
): Promise<Buffer> {
  const doc = createPdfDoc(true);
  const p = collectPdfBuffer(doc);
  const contentW = doc.page.width - PDF_MARGIN * 2;

  const PDF_LB_COLS = [
    { label: "#", key: "rank", width: 36, align: "center" as const },
    { label: "Tech ID", key: "techId", width: 72, align: "left" as const },
    { label: "Name", key: "fullName", width: 130, align: "left" as const },
    { label: "City", key: "city", width: 90, align: "left" as const },
    { label: "Total", key: "totalCalls", width: 55, align: "center" as const },
    { label: "Done", key: "done", width: 50, align: "center" as const },
    { label: "Pending", key: "pending", width: 55, align: "center" as const },
    {
      label: "Partial",
      key: "partialDone",
      width: 55,
      align: "center" as const,
    },
    {
      label: "Rate",
      key: "completionRate",
      width: 60,
      align: "center" as const,
    },
    { label: "Days", key: "daysWorked", width: 48, align: "center" as const },
    {
      label: "Avg h",
      key: "avgHoursWorked",
      width: 50,
      align: "center" as const,
    },
  ];
  const scale = contentW / PDF_LB_COLS.reduce((s, c) => s + c.width, 0);
  const cols = PDF_LB_COLS.map((c) => ({
    ...c,
    width: Math.round(c.width * scale),
  }));

  let y = 0;
  function newPage(first = false) {
    if (!first) doc.addPage();
    drawPdfPageHeader(
      doc,
      "Technician Leaderboard",
      `${data.length} technicians ranked by completion rate`,
    );
    y = 72;

    // Summary pills on first page
    if (first) {
      const pills = [
        {
          label: "Technicians",
          value: String(data.length),
          color: BRAND.pdf.primary,
        },
        {
          label: "Total Calls",
          value: String(data.reduce((s, e) => s + e.totalCalls, 0)),
          color: BRAND.pdf.partial,
        },
        {
          label: "Total Done",
          value: String(data.reduce((s, e) => s + e.done, 0)),
          color: BRAND.pdf.done,
        },
        {
          label: "Avg Rate",
          value: data.length
            ? pct(
                Math.round(
                  data.reduce((s, e) => s + e.completionRate, 0) / data.length,
                ),
              )
            : "—",
          color: BRAND.pdf.pending,
        },
      ];
      const pillW = Math.floor((contentW - 16 * 3) / 4);
      pills.forEach((p2, i) =>
        drawPdfStatPill(
          doc,
          p2.label,
          p2.value,
          p2.color,
          PDF_MARGIN + i * (pillW + 16),
          y,
          pillW,
          52,
        ),
      );
      y += 68;
    }

    y = drawPdfTableHeader(doc, cols, PDF_MARGIN, y);
  }

  newPage(true);
  data.forEach((entry, idx) => {
    if (y + 15 > doc.page.height - 30) {
      doc.addPage();
      newPage();
    }
    y = drawPdfDataRow(
      doc,
      cols,
      {
        rank: String(entry.rank),
        techId: entry.techId,
        fullName: entry.fullName,
        city: entry.city,
        totalCalls: String(entry.totalCalls),
        done: String(entry.done),
        pending: String(entry.pending),
        partialDone: String(entry.partialDone),
        completionRate: pct(entry.completionRate),
        daysWorked: String(entry.daysWorked),
        avgHoursWorked:
          entry.avgHoursWorked != null ? `${entry.avgHoursWorked}h` : "—",
      },
      PDF_MARGIN,
      y,
      15,
      idx % 2 === 1,
    );
  });

  if (!data.length) {
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BRAND.pdf.muted)
      .text("No leaderboard data.", PDF_MARGIN, y + 20, {
        align: "center",
        width: contentW,
      });
  }

  stampPdfFooters(doc, "Technician Leaderboard");
  doc.flushPages();
  doc.end();
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────
// SITE OVERVIEW
// ─────────────────────────────────────────────────────────────────────────────
const SO_COLS = [
  { header: "Company Name", key: "companyName", width: 26 },
  { header: "City", key: "city", width: 14 },
  { header: "Category", key: "category", width: 18 },
  { header: "Total Tickets", key: "total", width: 14 },
  { header: "Pending", key: "pending", width: 12 },
  { header: "Partial Done", key: "partialDone", width: 14 },
  { header: "Done", key: "done", width: 10 },
  { header: "Completion Rate", key: "completionRate", width: 16 },
] as const;

type SoRow = { [K in (typeof SO_COLS)[number]["key"]]: string | number };

function flattenSo(s: SiteOverviewReport["sites"][number]): SoRow {
  return {
    companyName: s.companyName,
    city: s.city,
    category: s.category,
    total: s.tickets.total,
    pending: s.tickets.pending,
    partialDone: s.tickets.partialDone,
    done: s.tickets.done,
    completionRate: pct(s.tickets.completionRate),
  };
}

export async function exportSiteOverviewToExcel(
  report: SiteOverviewReport,
): Promise<Buffer> {
  const wb = makeWb("Site Overview");
  const ws = wb.addWorksheet("Site Overview", {
    views: [{ state: "frozen", ySplit: 2 }],
    properties: { tabColor: { argb: BRAND.primary } },
  });

  addTitleRow(
    ws,
    `Site Overview  ·  ${report.sites.length} sites  ·  ${new Date().toLocaleDateString("en-IN")}`,
    SO_COLS.length,
  );
  ws.columns = SO_COLS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));
  const hRow = ws.getRow(2);
  hRow.values = SO_COLS.map((c) => c.header);
  hRow.eachCell((c) => XL.applyHeader(c));
  hRow.height = 22;

  const rows = report.sites.length ? report.sites.map(flattenSo) : [];
  rows.forEach((row, i) => {
    const r = ws.addRow(SO_COLS.map((c) => row[c.key]));
    r.eachCell((c) => XL.applyDataCell(c, i % 2 === 1));
    r.height = 18;
  });

  ws.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: 2, column: SO_COLS.length },
  };

  // City summary sheet
  const byCity = report.sites.reduce<
    Record<string, { sites: number; total: number; done: number }>
  >((acc, s) => {
    if (!acc[s.city]) acc[s.city] = { sites: 0, total: 0, done: 0 };
    acc[s.city].sites++;
    acc[s.city].total += s.tickets.total;
    acc[s.city].done += s.tickets.done;
    return acc;
  }, {});

  addSummarySheet(wb, [
    { metric: "Total Sites", value: report.sites.length },
    {
      metric: "Total Tickets",
      value: report.sites.reduce((s, r) => s + r.tickets.total, 0),
    },
    {
      metric: "Total Done",
      value: report.sites.reduce((s, r) => s + r.tickets.done, 0),
    },
    { metric: "", value: "" },
    { metric: "── By City ──", value: "" },
    ...Object.entries(byCity)
      .sort((a, b) => b[1].total - a[1].total)
      .map(([city, v]) => ({
        metric: `  ${city} (${v.sites} sites)`,
        value: v.total,
      })),
    { metric: "", value: "" },
    { metric: "Generated", value: new Date().toLocaleString("en-IN") },
  ]);

  return wb.xlsx.writeBuffer().then((ab) => Buffer.from(ab));
}

export function exportSiteOverviewToCsv(report: SiteOverviewReport): string {
  return buildCsv(
    SO_COLS.map((c) => c.header),
    report.sites.map(flattenSo) as unknown as Record<string, unknown>[],
  );
}

export async function exportSiteOverviewToPdf(
  report: SiteOverviewReport,
): Promise<Buffer> {
  const doc = createPdfDoc(true);
  const p = collectPdfBuffer(doc);
  const contentW = doc.page.width - PDF_MARGIN * 2;

  const PDF_SO_COLS = [
    {
      label: "Company",
      key: "companyName",
      width: 170,
      align: "left" as const,
    },
    { label: "City", key: "city", width: 90, align: "left" as const },
    { label: "Category", key: "category", width: 110, align: "left" as const },
    { label: "Total", key: "total", width: 55, align: "center" as const },
    { label: "Pending", key: "pending", width: 60, align: "center" as const },
    {
      label: "Partial",
      key: "partialDone",
      width: 60,
      align: "center" as const,
    },
    { label: "Done", key: "done", width: 55, align: "center" as const },
    {
      label: "Rate",
      key: "completionRate",
      width: 60,
      align: "center" as const,
    },
  ];
  const scale = contentW / PDF_SO_COLS.reduce((s, c) => s + c.width, 0);
  const cols = PDF_SO_COLS.map((c) => ({
    ...c,
    width: Math.round(c.width * scale),
  }));

  let y = 0;
  function newPage(first = false) {
    if (!first) doc.addPage();
    drawPdfPageHeader(doc, "Site Overview", `${report.sites.length} sites`);
    y = 72;

    if (first) {
      const totalTickets = report.sites.reduce(
        (s, r) => s + r.tickets.total,
        0,
      );
      const totalDone = report.sites.reduce((s, r) => s + r.tickets.done, 0);
      const pills = [
        {
          label: "Total Sites",
          value: String(report.sites.length),
          color: BRAND.pdf.primary,
        },
        {
          label: "Total Tickets",
          value: String(totalTickets),
          color: BRAND.pdf.partial,
        },
        { label: "Completed", value: String(totalDone), color: BRAND.pdf.done },
        {
          label: "Pending",
          value: String(totalTickets - totalDone),
          color: BRAND.pdf.pending,
        },
      ];
      const pillW = Math.floor((contentW - 16 * 3) / 4);
      pills.forEach((p2, i) =>
        drawPdfStatPill(
          doc,
          p2.label,
          p2.value,
          p2.color,
          PDF_MARGIN + i * (pillW + 16),
          y,
          pillW,
          52,
        ),
      );
      y += 68;
    }

    y = drawPdfTableHeader(doc, cols, PDF_MARGIN, y);
  }

  newPage(true);
  report.sites.forEach((site, idx) => {
    if (y + 15 > doc.page.height - 30) {
      doc.addPage();
      newPage();
    }
    y = drawPdfDataRow(
      doc,
      cols,
      {
        companyName: site.companyName,
        city: site.city,
        category: site.category,
        total: String(site.tickets.total),
        pending: String(site.tickets.pending),
        partialDone: String(site.tickets.partialDone),
        done: String(site.tickets.done),
        completionRate: pct(site.tickets.completionRate),
      },
      PDF_MARGIN,
      y,
      15,
      idx % 2 === 1,
    );
  });

  if (!report.sites.length) {
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BRAND.pdf.muted)
      .text("No site data.", PDF_MARGIN, y + 20, {
        align: "center",
        width: contentW,
      });
  }

  stampPdfFooters(doc, "Site Overview");
  doc.flushPages();
  doc.end();
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────
// TECHNICIAN DETAIL
// ─────────────────────────────────────────────────────────────────────────────
export async function exportTechnicianDetailToExcel(
  report: TechnicianDetailReport,
): Promise<Buffer> {
  const wb = makeWb("Tech Detail");

  // ── Profile sheet ─────────────────────────────────────────────────────────
  const ps = wb.addWorksheet("Profile", {
    properties: { tabColor: { argb: BRAND.primary } },
  });
  ps.columns = [
    { header: "Field", key: "field", width: 30 },
    { header: "Value", key: "value", width: 36 },
  ];
  addTitleRow(
    ps,
    `Technician Report  ·  ${report.fullName}  ·  ${new Date().toLocaleDateString("en-IN")}`,
    2,
  );
  const ph = ps.getRow(2);
  ph.values = ["Field", "Value"];
  ph.eachCell((c) => XL.applyHeader(c));
  ph.height = 22;

  const profileRows = [
    { field: "Tech ID", value: report.techId },
    { field: "Full Name", value: report.fullName },
    { field: "City", value: report.city },
    { field: "Status", value: report.isActive ? "Active" : "Inactive" },
    { field: "", value: "" },
    { field: "── Tickets ──", value: "" },
    { field: "Total", value: report.tickets.total },
    { field: "Done", value: report.tickets.done },
    { field: "Pending", value: report.tickets.pending },
    { field: "Partial Done", value: report.tickets.partialDone },
    { field: "Completion Rate", value: pct(report.tickets.completionRate) },
    { field: "", value: "" },
    { field: "── Timesheet ──", value: "" },
    { field: "Days Present", value: report.timesheetSummary.daysPresent },
    { field: "Total Hours", value: report.timesheetSummary.totalHours },
    {
      field: "Avg Hours / Day",
      value: report.timesheetSummary.avgHoursPerDay ?? "—",
    },
  ];

  profileRows.forEach((row, i) => {
    const r = ps.addRow(row);
    const isSec = String(row.field).startsWith("──");
    r.getCell(1).font = {
      bold: isSec || !row.field,
      size: 9,
      name: "Calibri",
      color: { argb: isSec ? BRAND.primary : "000000" },
    };
    r.getCell(2).font = {
      bold: !isSec && !!row.field,
      size: 9,
      name: "Calibri",
    };
    if (!isSec && row.field && i % 2 === 0)
      r.eachCell((c) => {
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: BRAND.altRowBg },
        };
      });
    r.height = 18;
  });

  // ── Category breakdown sheet ───────────────────────────────────────────────
  if (report.ticketsByCategory?.length) {
    const cs = wb.addWorksheet("By Category");
    cs.columns = [
      { header: "Category", key: "category", width: 28 },
      { header: "Total", key: "total", width: 12 },
      { header: "Done", key: "done", width: 12 },
      { header: "Pending", key: "pending", width: 12 },
      { header: "Rate", key: "completionRate", width: 16 },
    ];
    addTitleRow(cs, "Tickets by Category", 5);
    const ch = cs.getRow(2);
    ch.values = ["Category", "Total", "Done", "Pending", "Rate"];
    ch.eachCell((c) => XL.applyHeader(c));
    ch.height = 22;
    report.ticketsByCategory.forEach((row, i) => {
      const pending = (row.total ?? 0) - (row.done ?? 0);
      const completionRate = row.total
        ? Math.round(((row.done ?? 0) / row.total) * 100)
        : 0;
      const r = cs.addRow({
        category: row.category,
        total: row.total,
        done: row.done,
        pending,
        completionRate: pct(completionRate),
      });
      r.eachCell((c) => XL.applyDataCell(c, i % 2 === 1));
      r.height = 18;
    });
  }

  // ── Timesheet sheet ───────────────────────────────────────────────────────
  if ((report as any).timesheet?.length) {
    const ts = wb.addWorksheet("Timesheet");
    ts.columns = [
      { header: "Date", key: "date", width: 16 },
      { header: "Clock In", key: "clockIn", width: 16 },
      { header: "Clock Out", key: "clockOut", width: 16 },
      { header: "Hours", key: "hoursWorked", width: 12 },
      { header: "Status", key: "status", width: 14 },
    ];
    addTitleRow(ts, "Timesheet", 5);
    const th = ts.getRow(2);
    th.values = ["Date", "Clock In", "Clock Out", "Hours", "Status"];
    th.eachCell((c) => XL.applyHeader(c));
    th.height = 22;
    (report as any).timesheet.forEach((row: any, i: number) => {
      const r = ts.addRow({
        date: row.date,
        clockIn: row.clockIn
          ? new Date(row.clockIn).toLocaleTimeString("en-IN")
          : "—",
        clockOut: row.clockOut
          ? new Date(row.clockOut).toLocaleTimeString("en-IN")
          : "—",
        hoursWorked: row.hoursWorked ?? "—",
        status: row.hoursWorked != null ? "Present" : "Absent",
      });
      r.eachCell((c, col) => {
        XL.applyDataCell(c, i % 2 === 1);
        if (col === 5) {
          c.font = {
            ...c.font,
            bold: true,
            color: {
              argb: row.hoursWorked != null ? BRAND.done : BRAND.danger,
            },
          };
        }
      });
      r.height = 18;
    });
  }

  // ── Recent tickets sheet ──────────────────────────────────────────────────
  if (report.tickets.recentTickets?.length) {
    const rts = wb.addWorksheet("Recent Tickets");
    rts.columns = [
      { header: "Ticket #", key: "ticketNo", width: 16 },
      { header: "Issue", key: "issueBrief", width: 32 },
      { header: "Customer", key: "customerName", width: 22 },
      { header: "Category", key: "productCategory", width: 18 },
      { header: "Status", key: "status", width: 14 },
      { header: "Priority", key: "priority", width: 12 },
      { header: "Created", key: "createdAt", width: 18 },
      { header: "Closed", key: "closedAt", width: 18 },
    ];
    addTitleRow(rts, "Recent Tickets", 8);
    const rh = rts.getRow(2);
    rh.values = [
      "Ticket #",
      "Issue",
      "Customer",
      "Category",
      "Status",
      "Priority",
      "Created",
      "Closed",
    ];
    rh.eachCell((c) => XL.applyHeader(c));
    rh.height = 22;
    report.tickets.recentTickets.forEach((row: any, i: number) => {
      const r = rts.addRow({
        ...row,
        createdAt: fmtDate(row.createdAt),
        closedAt: row.closedAt ? fmtDate(row.closedAt) : "—",
      });
      r.eachCell((c, col) => {
        XL.applyDataCell(c, i % 2 === 1);
        if (col === 5)
          c.font = {
            ...c.font,
            bold: true,
            color: { argb: XL.statusColor(row.status) },
          };
      });
      r.height = 18;
    });
  }

  return wb.xlsx.writeBuffer().then((ab) => Buffer.from(ab));
}

export function exportTechnicianDetailToCsv(
  report: TechnicianDetailReport,
): string {
  const catBreakdown = (report.ticketsByCategory ?? [])
    .map((c) => `${c.category}(${c.done}/${c.total})`)
    .join("; ");
  const rows = [
    {
      "Tech ID": report.techId,
      "Full Name": report.fullName,
      City: report.city,
      "Is Active": report.isActive ? "Yes" : "No",
      "Total Tickets": report.tickets.total,
      Done: report.tickets.done,
      Pending: report.tickets.pending,
      "Partial Done": report.tickets.partialDone,
      "Completion Rate": pct(report.tickets.completionRate),
      "By Category": catBreakdown,
      "Days Present": report.timesheetSummary.daysPresent,
      "Total Hours": report.timesheetSummary.totalHours,
      "Avg Hours/Day": report.timesheetSummary.avgHoursPerDay ?? "—",
    },
  ];
  return buildCsv(
    Object.keys(rows[0]),
    rows as unknown as Record<string, unknown>[],
  );
}

export async function exportTechnicianDetailToPdf(
  report: TechnicianDetailReport,
): Promise<Buffer> {
  const doc = createPdfDoc(false);
  const p = collectPdfBuffer(doc);
  const contentW = doc.page.width - PDF_MARGIN * 2;

  drawPdfPageHeader(
    doc,
    "Technician Performance Report",
    `${report.fullName}  ·  ${report.techId}`,
  );
  let y = 72;

  // Stat pills
  const pills = [
    {
      label: "Total Tickets",
      value: String(report.tickets.total),
      color: BRAND.pdf.primary,
    },
    {
      label: "Done",
      value: String(report.tickets.done),
      color: BRAND.pdf.done,
    },
    {
      label: "Pending",
      value: String(report.tickets.pending),
      color: BRAND.pdf.pending,
    },
    {
      label: "Partial",
      value: String(report.tickets.partialDone),
      color: BRAND.pdf.partial,
    },
  ];
  const pillW = Math.floor((contentW - 16 * 3) / 4);
  pills.forEach((p2, i) =>
    drawPdfStatPill(
      doc,
      p2.label,
      p2.value,
      p2.color,
      PDF_MARGIN + i * (pillW + 16),
      y,
      pillW,
      52,
    ),
  );
  y += 68;

  // Rate bar
  const rate = report.tickets.completionRate;
  doc.rect(PDF_MARGIN, y, contentW, 24).fill(BRAND.pdf.lightGray);
  doc
    .rect(PDF_MARGIN, y, Math.round((contentW * rate) / 100), 24)
    .fill(BRAND.pdf.primary + "55");
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(BRAND.pdf.primary)
    .text(`Completion Rate: ${pct(rate)}`, PDF_MARGIN + 8, y + 7, {
      lineBreak: false,
    });
  y += 36;

  if (report.ticketsByCategory?.length) {
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(BRAND.pdf.text)
      .text("Tickets by Category", PDF_MARGIN, y + 4);
    y += 18;

    const catCols = [
      { label: "Category", key: "category", width: 210, align: "left" as const },
      { label: "Total", key: "total", width: 70, align: "center" as const },
      { label: "Done", key: "done", width: 70, align: "center" as const },
      { label: "Pending", key: "pending", width: 70, align: "center" as const },
      { label: "Rate", key: "completionRate", width: 90, align: "center" as const },
    ];
    const scale = contentW / catCols.reduce((s, c) => s + c.width, 0);
    const sCols = catCols.map((c) => ({ ...c, width: Math.round(c.width * scale) }));
    y = drawPdfTableHeader(doc, sCols, PDF_MARGIN, y);

    report.ticketsByCategory.forEach((row, i) => {
      if (y + 15 > doc.page.height - 30) {
        doc.addPage();
        drawPdfPageHeader(
          doc,
          "Technician Performance Report",
          `${report.fullName} (continued)`,
        );
        y = 72;
        y = drawPdfTableHeader(doc, sCols, PDF_MARGIN, y);
      }
      const pending = (row.total ?? 0) - (row.done ?? 0);
      const completionRate = row.total ? Math.round((row.done / row.total) * 100) : 0;

      y = drawPdfDataRow(
        doc,
        sCols,
        {
          category: row.category,
          total: String(row.total),
          done: String(row.done),
          pending: String(pending),
          completionRate: pct(completionRate),
        },
        PDF_MARGIN,
        y,
        14,
        i % 2 === 1,
      );
    });
  }

  stampPdfFooters(doc, "Technician Report");
  doc.flushPages();
  doc.end();
  return p;
}
