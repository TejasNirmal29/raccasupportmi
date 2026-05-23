import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { IWarranty } from "./interface.mts";

interface WarrantyExportRow {
  "Warranty No.": string;
  Status: string;
  "Customer Name": string;
  "Product Category": string;
  "Serial Number": string;
  Description: string | null;
  "Start Date": string;
  "Period (Years)": number;
  "Period (Months)": number;
  "Expires At": string;
  "Days Remaining": number;
  "Invoice URL": string | null;
  "Created By": string;
  "Created By Type": string;
  "Created At": string;
  "Updated At": string;
}

class WarrantyExportService {
  private formatDate(date: Date | null): string {
    if (!date) return "";
    return new Date(date).toLocaleString("en-IN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  private escapeCsv(value: any): string {
    if (value === null || value === undefined) return "";
    const strValue = String(value);
    if (
      strValue.includes(",") ||
      strValue.includes('"') ||
      strValue.includes("\n")
    ) {
      return `"${strValue.replace(/"/g, '""')}"`;
    }
    return strValue;
  }

  private getDaysRemaining(expiresAt: Date): number {
    const today = new Date();
    const expires = new Date(expiresAt);
    const diffTime = expires.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  }

  private flattenWarrantyToRow(warranty: IWarranty): WarrantyExportRow {
    return {
      "Warranty No.": warranty.warrantyNo,
      Status: warranty.status,
      "Customer Name": warranty.customer.companyName,
      "Product Category": warranty.productCategory.name,
      "Serial Number": warranty.serialNumber,
      Description: warranty.description,
      "Start Date": new Date(warranty.startDate).toLocaleDateString("en-IN"),
      "Period (Years)": warranty.periodYears,
      "Period (Months)": warranty.periodMonths,
      "Expires At": new Date(warranty.expiresAt).toLocaleDateString("en-IN"),
      "Days Remaining": this.getDaysRemaining(warranty.expiresAt),
      "Invoice URL": warranty.invoiceUrl,
      "Created By": warranty.createdByActorName,
      "Created By Type": warranty.createdByActorType,
      "Created At": this.formatDate(warranty.createdAt),
      "Updated At": this.formatDate(warranty.updatedAt),
    };
  }

  async exportToExcel(warranties: IWarranty[]): Promise<Buffer> {
    const rows = warranties.map((warranty) =>
      this.flattenWarrantyToRow(warranty),
    );

    if (rows.length === 0) {
      const emptyRow: WarrantyExportRow = {
        "Warranty No.": "",
        Status: "",
        "Customer Name": "",
        "Product Category": "",
        "Serial Number": "",
        Description: "",
        "Start Date": "",
        "Period (Years)": 0,
        "Period (Months)": 0,
        "Expires At": "",
        "Days Remaining": 0,
        "Invoice URL": "",
        "Created By": "",
        "Created By Type": "",
        "Created At": "",
        "Updated At": "",
      };
      rows.push(emptyRow);
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "Warranty Management";
    wb.created = new Date();

    const ws = wb.addWorksheet("Warranties", {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    const HEADER_BG = "1E3A5F";
    const HEADER_FG = "FFFFFF";
    const ROW_ALT_BG = "EBF2FA";
    const BORDER_COLOR = "B0C4DE";

    const headers = Object.keys(rows[0] || {});
    ws.columns = headers.map((h) => ({
      header: h,
      key: h,
      width: Math.max(15, h.length + 2),
    }));

    const headerRow = ws.getRow(1);
    headerRow.eachCell((cell) => {
      cell.font = {
        bold: true,
        color: { argb: HEADER_FG },
        size: 10,
        name: "Calibri",
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: HEADER_BG },
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        bottom: { style: "medium", color: { argb: BORDER_COLOR } },
        right: { style: "thin", color: { argb: BORDER_COLOR } },
      };
    });
    headerRow.height = 22;

    rows.forEach((row, i) => {
      const dataRow = ws.addRow(row);
      const isAlt = i % 2 === 1;
      dataRow.eachCell((cell) => {
        cell.font = { size: 9, name: "Calibri" };
        cell.alignment = { vertical: "middle", wrapText: false };
        if (isAlt) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: ROW_ALT_BG },
          };
        }
        cell.border = {
          bottom: { style: "hair", color: { argb: BORDER_COLOR } },
          right: { style: "hair", color: { argb: BORDER_COLOR } },
        };
      });
      dataRow.height = 18;
    });

    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: headers.length },
    };

    // Summary sheet
    const summary = wb.addWorksheet("Summary");
    summary.columns = [
      { header: "Metric", key: "metric", width: 30 },
      { header: "Value", key: "value", width: 20 },
    ];
    summary.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: HEADER_FG }, size: 10 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: HEADER_BG },
      };
      cell.alignment = { horizontal: "center" };
    });
    const statusCounts = rows.reduce<Record<string, number>>((acc, w: any) => {
      acc[w.Status] = (acc[w.Status] ?? 0) + 1;
      return acc;
    }, {});
    const summaryData = [
      { metric: "Total Warranties", value: rows.length },
      { metric: "Export Generated", value: new Date().toLocaleString("en-IN") },
      ...Object.entries(statusCounts).map(([k, v]) => ({
        metric: k,
        value: v,
      })),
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
            fgColor: { argb: ROW_ALT_BG },
          };
        });
      rr.height = 17;
    });

    const ab = await wb.xlsx.writeBuffer();
    return Buffer.from(ab as ArrayBuffer);
  }

  exportToCsv(warranties: IWarranty[]): string {
    const rows = warranties.map((warranty) =>
      this.flattenWarrantyToRow(warranty),
    );

    if (rows.length === 0) return "";

    const headers = Object.keys(rows[0]);
    const csvLines: string[] = [
      headers.map((h) => this.escapeCsv(h)).join(","),
    ];

    for (const row of rows) {
      const values = headers.map((header) =>
        this.escapeCsv((row as any)[header]),
      );
      csvLines.push(values.join(","));
    }

    return csvLines.join("\n");
  }

  exportToPdf(warranties: IWarranty[]): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const chunks: Buffer[] = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc
        .fontSize(18)
        .font("Helvetica-Bold")
        .text("Warranties Report", { align: "center" });
      doc.moveDown();
      doc
        .fontSize(10)
        .font("Helvetica")
        .text(`Generated: ${new Date().toLocaleString("en-IN")}`, {
          align: "right",
        });
      doc.moveDown();
      doc
        .fontSize(11)
        .text(`Total Records: ${warranties.length}`, { underline: true });
      doc.moveDown();

      const pageWidth = doc.page.width - 80;
      const colWidth = pageWidth / 5;
      const columns = [
        "Warranty No.",
        "Status",
        "Serial Number",
        "Customer",
        "Days Left",
      ];

      doc.fontSize(9).font("Helvetica-Bold");
      let x = 40;
      for (const col of columns) {
        doc.text(col, x, doc.y, { width: colWidth, align: "left" });
        x += colWidth;
      }

      doc
        .moveTo(40, doc.y + 5)
        .lineTo(doc.page.width - 40, doc.y + 5)
        .stroke();
      doc.moveDown();

      doc.fontSize(8).font("Helvetica");
      for (const warranty of warranties) {
        if (doc.y > doc.page.height - 60) {
          doc.addPage();
          doc.moveDown();
        }

        x = 40;
        const daysRemaining = this.getDaysRemaining(warranty.expiresAt);
        const rowData = [
          warranty.warrantyNo,
          warranty.status,
          warranty.serialNumber.substring(0, 12),
          warranty.customer.companyName.substring(0, 12),
          String(daysRemaining),
        ];

        for (const data of rowData) {
          doc.text(data, x, doc.y, { width: colWidth, align: "left" });
          x += colWidth;
        }

        doc.moveDown(1.2);
      }

      doc.end();
    });
  }
}

const warrantyExportService = new WarrantyExportService();
export default warrantyExportService;
