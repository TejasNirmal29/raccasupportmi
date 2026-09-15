import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { IExpenseReport } from "./interface.mts";

interface ExpenseExportRow {
  "Expense No": string;
  Category: string;
  "Other Category": string | null;
  "Spent At": string;
  Amount: number;
  "Approved Amount": number | null;
  Description: string | null;
  "Customer Name": string | null;
  "PO Number": string | null;
  "Receipt Count": number;
  Status: string;
  "Submitted By": string;
  "Submitted By Type": string;
  Assignee: string | null;
  "Approval Taken From": string;
  "Approved By": string | null;
  "Approval Date": string | null;
  "Rejection Reason": string | null;
  "Transaction Tracking ID": string | null;
  "Paid At": string | null;
  "Paid Amount": number | null;
  "Payment Method": string | null;
  "Payment Note": string | null;
  "Paid By": string | null;
  "Close Reason": string | null;
  "Created At": string;
  "Updated At": string;
}

class ExpenseExportService {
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

  private flattenExpenseToRow(expense: IExpenseReport): ExpenseExportRow {
    const assignee =
      expense.assigneeUser?.name ??
      expense.assigneeTech?.fullName ??
      null;
    return {
      "Expense No": expense.expenseNo,
      Category: expense.category,
      "Other Category": expense.otherCategory,
      "Spent At": new Date(expense.spentAt).toLocaleDateString("en-IN"),
      Amount: expense.amount,
      "Approved Amount": expense.approvedAmount,
      Description: expense.description,
      "Customer Name": expense.customerName,
      "PO Number": expense.poNumber,
      "Receipt Count": expense.receiptUrl.length,
      Status: expense.status,
      "Submitted By": expense.submittedByActorName,
      "Submitted By Type": expense.submittedByActorType,
      Assignee: assignee,
      "Approval Taken From":
        expense.approvalTakenFromType === "ADMIN"
          ? (expense.approvalTakenFrom?.name ?? "N/A")
          : (expense.approvalTakenFromName ?? "N/A"),
      "Approved By": expense.approver?.name ?? expense.approvedByName,
      "Approval Date": this.formatDate(expense.approvedAt),
      "Rejection Reason": expense.rejectionReason,
      "Transaction Tracking ID": expense.paymentRef,
      "Paid At": this.formatDate(expense.paidAt),
      "Paid Amount": expense.paidAmount,
      "Payment Method": expense.paymentMethod,
      "Payment Note": expense.paymentNote,
      "Paid By": expense.paidByName,
      "Close Reason": expense.closeReason,
      "Created At": this.formatDate(expense.createdAt),
      "Updated At": this.formatDate(expense.updatedAt),
    };
  }

  async exportToExcel(expenses: IExpenseReport[]): Promise<Buffer> {
    const rows = expenses.map((expense) => this.flattenExpenseToRow(expense));

    if (rows.length === 0) {
      const emptyRow: ExpenseExportRow = {
        "Expense No": "",
        Category: "",
        "Other Category": "",
        "Spent At": "",
        Amount: 0,
        "Approved Amount": null,
        Description: "",
        "Customer Name": "",
        "PO Number": "",
        "Receipt Count": 0,
        Status: "",
        "Submitted By": "",
        "Submitted By Type": "",
        Assignee: "",
        "Approval Taken From": "",
        "Approved By": "",
        "Approval Date": "",
        "Rejection Reason": "",
        "Transaction Tracking ID": "",
        "Paid At": "",
        "Paid Amount": null,
        "Payment Method": "",
        "Payment Note": "",
        "Paid By": "",
        "Close Reason": "",
        "Created At": "",
        "Updated At": "",
      };
      rows.push(emptyRow);
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "Expense System";
    wb.created = new Date();

    const ws = wb.addWorksheet("Expenses", {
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
        if (isAlt)
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: ROW_ALT_BG },
          };
        cell.border = {
          bottom: { style: "hair", color: { argb: BORDER_COLOR } },
          right: { style: "hair", color: { argb: BORDER_COLOR } },
        };
      });
      dataRow.height = 18;
    });

    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1 + rows.length, column: headers.length },
    };

    // Summary sheet with totals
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
    const totalAmount = rows.reduce(
      (s, r: any) => s + Number(r.Amount || 0),
      0,
    );
    const summaryData = [
      {
        metric: "Total Expenses",
        value: `₹${totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
      },
      { metric: "Total Records", value: rows.length },
      { metric: "Generated", value: new Date().toLocaleString("en-IN") },
    ];
    summaryData.forEach((r, i) => {
      const rr = summary.addRow(r);
      rr.getCell(1).font = { size: 9 };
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

  exportToCsv(expenses: IExpenseReport[]): string {
    const rows = expenses.map((expense) => this.flattenExpenseToRow(expense));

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

  exportToPdf(expenses: IExpenseReport[]): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const chunks: Buffer[] = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc
        .fontSize(18)
        .font("Helvetica-Bold")
        .text("Expenses Report", { align: "center" });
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
        .text(`Total Records: ${expenses.length}`, { underline: true });
      doc.moveDown();

      const pageWidth = doc.page.width - 80;
      const colWidth = pageWidth / 5;
      const columns = ["Category", "Amount", "Status", "Submitted By", "Date"];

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
      for (const expense of expenses) {
        if (doc.y > doc.page.height - 60) {
          doc.addPage();
          doc.moveDown();
        }

        x = 40;
        const rowData = [
          expense.category.substring(0, 12),
          `₹${expense.amount}`,
          expense.status,
          expense.submittedByActorName.substring(0, 12),
          new Date(expense.spentAt).toLocaleDateString("en-IN"),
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

const expenseExportService = new ExpenseExportService();
export default expenseExportService;
