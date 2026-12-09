import PDFDocument from "pdfkit";
import fs from "fs";
import {
  letterContentWidth,
  loadPdfEmbedImage,
  resolveStoredImagePath,
} from "../../quotations/quotation-letter-common.mts";
import { resolveBrandingAbsolutePath } from "../../quotations/branding-upload.mts";
import { registerQuotationPdfFonts } from "../../quotations/pdf/utils/pdfFonts.mts";
import {
  drawFittedImage,
  measureFittedImageSize,
} from "../../quotations/pdf/utils/fitImage.mts";
import { COLORS, FONTS } from "../../quotations/pdf/constants/index.mts";
import type { PDFDoc } from "../../quotations/pdf/types.mts";
import type { IQuotationSettings } from "../../quotations/settings.service.mts";
import {
  formatExportDate,
  sanitizeExportFilename,
} from "@/lib/export-filename.mts";
import { resolveSignatoryAbsolutePath } from "../signatory-upload.mts";
import type {
  IDeliveryChallan,
  IDeliveryChallanLineItem,
} from "../interface.mts";

export function deliveryChallanPdfFilename(
  customerName: string,
  challanDate: Date | string,
): string {
  const safe = sanitizeExportFilename(customerName) || "Customer";
  return `DC ${safe} ${formatExportDate(challanDate)}.pdf`;
}

const FILL = {
  header: "#BFD9F2",
  total: "#F3F7FB",
} as const;

const BORDER = "#000000";
const STROKE = 0.85;
const MARGIN = 28;
const TITLE_H = 20;
const TABLE_HEADER_H = 18;
const ACK_H = 20;
const SIG_H = 76;
const PAD = 5;
const ROW_MIN_H = 22;
const TOTAL_ROW_H = 18;
const COL = { sr: 40, qty: 66, remark: 92 } as const;
const LETTERHEAD_MAX_H = 96;
const META_GAP = 3;
const META_ROW_GAP = 1.5;
const FS = { title: 12, body: 9, cell: 8.5, serial: 7.5, meta: 8.5 } as const;

const REMARK_LABEL: Record<string, string> = {
  REGULAR_SALES: "Regular Sales",
  DEMO: "Demo",
  RETURN: "Return",
  REPLACEMENT: "Replacement",
  STOCK_TRANSFER: "Stock Transfer",
  OTHERS: "Others",
};

type PreparedLine = {
  index: number;
  nameLines: string[];
  lineHeights: number[];
  qty: string;
  remark: string;
  qtyH: number;
  remH: number;
  rowH: number;
};

function trimOrNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function formatDcDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}.${d.getFullYear()}`;
}

function formatPoDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${String(d.getFullYear()).slice(-2)}`;
}

function remarkLabel(line: IDeliveryChallanLineItem): string {
  if (line.remark === "OTHERS") {
    return trimOrNull(line.remarkOther) || "Others";
  }
  return REMARK_LABEL[line.remark] ?? line.remark;
}

function qtyLabel(qty: number, uom: string | null): string {
  const n = Number.isInteger(qty) ? String(qty) : String(qty);
  const unit = (uom?.trim() || "No.").replace(/\.$/, "").toUpperCase();
  return `${n} ${unit}`;
}

function formatTotalAmount(amount: number): string {
  const whole = Number.isInteger(amount)
    ? String(Math.round(amount))
    : amount.toLocaleString("en-IN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
  return `Total Amount - ${whole}/-`;
}

/** Pack serials across the full Item Name width; wrap to the next row when full. */
function packSerialLines(
  doc: PDFDoc,
  serials: string[],
  width: number,
): string[] {
  if (serials.length === 0) return [];
  doc.font(FONTS.bold).fontSize(FS.serial);
  const sep = " / ";
  const prefix = "S/N - ";
  const lines: string[] = [];
  let current = "";
  let usedPrefix = false;
  const fits = (text: string) => doc.widthOfString(text) <= width;

  for (const sn of serials) {
    const lead = !usedPrefix && current.length === 0 ? prefix : "";
    const piece =
      current.length === 0 ? `${lead}${sn}` : `${current}${sep}${sn}`;
    if (fits(piece)) {
      current = piece;
      if (lead) usedPrefix = true;
      continue;
    }
    if (current) {
      lines.push(current);
      current = sn;
      if (!fits(current)) {
        lines.push(current);
        current = "";
      }
      continue;
    }
    lines.push(piece);
    usedPrefix = true;
    current = "";
  }
  if (current) lines.push(current);
  return lines;
}

function itemNameLines(
  doc: PDFDoc,
  line: IDeliveryChallanLineItem,
  textW: number,
): string[] {
  const title = line.description?.trim() || "—";
  const code = line.sku?.trim() || line.hsnSac?.trim() || "";
  const headed = code ? `${title} (${code})` : title;
  const serials = (line.serials ?? [])
    .map((s) => s.serialNumber?.trim())
    .filter(Boolean) as string[];
  return [headed, ...packSerialLines(doc, serials, textW)];
}

function customerBlockText(dc: IDeliveryChallan): string {
  const c = dc.customer;
  const hasShip =
    trimOrNull(dc.shippingCompanyName) ||
    trimOrNull(dc.shippingAddress) ||
    trimOrNull(dc.shippingCity);

  const company =
    (hasShip ? trimOrNull(dc.shippingCompanyName) : null) ||
    trimOrNull(c?.companyName) ||
    "—";
  const address =
    (hasShip ? trimOrNull(dc.shippingAddress) : null) ||
    trimOrNull(c?.address) ||
    "";
  const city =
    (hasShip ? trimOrNull(dc.shippingCity) : null) ||
    trimOrNull(c?.city) ||
    "";
  const state = hasShip ? trimOrNull(dc.shippingState) : null;
  const pin = hasShip ? trimOrNull(dc.shippingPincode) : null;
  const contact =
    (hasShip ? trimOrNull(dc.shippingContactName) : null) ||
    trimOrNull(c?.pocName) ||
    "";
  const phone =
    (hasShip ? trimOrNull(dc.shippingPhone) : null) ||
    trimOrNull(c?.pocPhone) ||
    (!trimOrNull(c?.secondaryPocName)
      ? trimOrNull(c?.secondaryPocPhone)
      : null) ||
    "";
  const gst =
    (hasShip ? trimOrNull(dc.shippingGstNumber) : null) ||
    trimOrNull(c?.gstNumber) ||
    "";

  const parts: string[] = [company];
  if (address) parts.push(address);
  const locality = [city, state, pin].filter(Boolean).join("-");
  if (locality) parts.push(locality);
  let body = parts.join(", ");
  if (contact || phone) {
    body = `${body}; ${[contact, phone].filter(Boolean).join("-")}`;
  }
  if (gst) body = `${body}, GSTIN: ${gst}`;
  return body;
}

function metaLines(dc: IDeliveryChallan): string[] {
  const lines: string[] = [];
  if (dc.transportMode?.trim()) {
    lines.push(`Courier: ${dc.transportMode.trim()}`);
  }
  lines.push(`Delivery Challan No: ${dc.dcNo}`);
  lines.push(
    `PO No: ${dc.customerPoNumber?.trim() || "—"}, PO Date: ${formatPoDate(dc.customerPoDate)}`,
  );
  lines.push(`Date: ${formatDcDate(dc.challanDate)}`);
  return lines;
}

function strokeRect(
  doc: PDFDoc,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  doc.rect(x, y, w, h).strokeColor(BORDER).lineWidth(STROKE).stroke();
}

function fillStroke(
  doc: PDFDoc,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  doc.rect(x, y, w, h).fillColor(fill).fill();
  strokeRect(doc, x, y, w, h);
}

function hLine(doc: PDFDoc, x: number, y: number, w: number): void {
  doc
    .moveTo(x, y)
    .lineTo(x + w, y)
    .strokeColor(BORDER)
    .lineWidth(STROKE)
    .stroke();
}

function vLine(doc: PDFDoc, x: number, y0: number, y1: number): void {
  doc
    .moveTo(x, y0)
    .lineTo(x, y1)
    .strokeColor(BORDER)
    .lineWidth(STROKE)
    .stroke();
}

/** Measure item column height using the same fonts/sizes as draw. */
function measureNameBlock(
  doc: PDFDoc,
  lines: string[],
  width: number,
): { height: number; lineHeights: number[] } {
  const lineHeights: number[] = [];
  let height = 0;
  lines.forEach((text, i) => {
    const size = i === 0 ? FS.body : FS.serial;
    const gap = i === 0 ? 1.2 : 0.35;
    doc.font(FONTS.bold).fontSize(size);
    const h = doc.heightOfString(text, { width, lineGap: 0.4 });
    lineHeights.push(h);
    height += h + (i < lines.length - 1 ? gap : 0);
  });
  return { height, lineHeights };
}

function prepareLines(
  doc: PDFDoc,
  lines: IDeliveryChallanLineItem[],
  itemW: number,
): PreparedLine[] {
  const textW = itemW - PAD * 2;
  return lines.map((line, index) => {
    const nameLines = itemNameLines(doc, line, textW);
    const qty = qtyLabel(line.quantity, line.uom);
    const remark = remarkLabel(line);
    const { height: nameH, lineHeights } = measureNameBlock(
      doc,
      nameLines,
      textW,
    );
    doc.font(FONTS.bold).fontSize(FS.cell);
    const qtyH = doc.heightOfString(qty, { width: COL.qty - PAD * 2 });
    const remH = doc.heightOfString(remark, { width: COL.remark - PAD * 2 });
    return {
      index,
      nameLines,
      lineHeights,
      qty,
      remark,
      qtyH,
      remH,
      rowH: Math.max(ROW_MIN_H, Math.max(nameH, qtyH, remH) + PAD * 2),
    };
  });
}

function centerTextY(rowTop: number, rowH: number, textH: number): number {
  return rowTop + Math.max((rowH - textH) / 2, PAD * 0.5);
}

export async function generateDeliveryChallanPdf(ctx: {
  dc: IDeliveryChallan;
  settings: IQuotationSettings;
  orgRecord: Record<string, unknown>;
  dcSettings?: {
    letterheadPath?: string | null;
    acknowledgmentText?: string | null;
    defaultSignatoryName?: string | null;
    defaultSignatoryImagePath?: string | null;
  } | null;
}): Promise<Buffer> {
  const { dc, settings, orgRecord, dcSettings } = ctx;
  const companyName = settings.companyName?.trim() || "Racca Infotech";

  const dcLetterheadAbs = resolveBrandingAbsolutePath(dcSettings?.letterheadPath);
  const bannerPath =
    (dcLetterheadAbs && fs.existsSync(dcLetterheadAbs) ? dcLetterheadAbs : null) ||
    resolveStoredImagePath(orgRecord, "quotationHeaderPath") ||
    resolveStoredImagePath(orgRecord, "letterheadPath") ||
    resolveStoredImagePath(orgRecord, "headerBannerPath");
  const logoPath = bannerPath
    ? null
    : resolveBrandingAbsolutePath(settings.logoPath);

  const signatoryAbs =
    resolveSignatoryAbsolutePath(dc.signatoryImagePath) ||
    resolveSignatoryAbsolutePath(dcSettings?.defaultSignatoryImagePath);
  const signatoryName =
    trimOrNull(dc.signatoryName) ||
    trimOrNull(dcSettings?.defaultSignatoryName);

  const [headerImage, signatoryImage] = await Promise.all([
    bannerPath
      ? loadPdfEmbedImage(bannerPath)
      : logoPath
        ? loadPdfEmbedImage(logoPath)
        : Promise.resolve(null),
    signatoryAbs && fs.existsSync(signatoryAbs)
      ? loadPdfEmbedImage(signatoryAbs)
      : Promise.resolve(null),
  ]);

  const ack =
    dcSettings?.acknowledgmentText?.trim() ||
    "Received the above mentioned goods in good order & condition.";

  const pdfTitle = deliveryChallanPdfFilename(
    dc.customer?.companyName ?? "Customer",
    dc.challanDate,
  ).replace(/\.pdf$/i, "");

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 0,
      size: "A4",
      compress: true,
      autoFirstPage: true,
      info: {
        Title: pdfTitle,
        Author: companyName,
        Subject: `Delivery Challan ${dc.dcNo}`,
      },
    });

    registerQuotationPdfFonts(doc);

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageW = doc.page.width as number;
    const pageH = doc.page.height as number;
    const x0 = MARGIN;
    const formW = letterContentWidth(pageW);
    const formBottom = pageH - MARGIN;
    const footerH = ACK_H + SIG_H;

    const itemW = formW - COL.sr - COL.qty - COL.remark;
    const colsX = [
      x0,
      x0 + COL.sr,
      x0 + COL.sr + itemW,
      x0 + COL.sr + itemW + COL.qty,
    ];
    const colsW = [COL.sr, itemW, COL.qty, COL.remark];
    const headers = ["Sr. No.", "Item Name", "Quantity", "REMARK"];

    const custText = customerBlockText(dc);
    const meta = metaLines(dc);
    const prepared = prepareLines(doc, dc.lineItems ?? [], itemW);

    let formTop = MARGIN;
    let cachedLetterheadH: number | null = null;
    const isBanner = Boolean(bannerPath);

    const drawTableHeader = (y: number): number => {
      fillStroke(doc, x0, y, formW, TABLE_HEADER_H, FILL.header);
      doc.font(FONTS.bold).fontSize(FS.cell).fillColor(COLORS.text);
      for (let i = 0; i < headers.length; i++) {
        doc.text(headers[i]!, colsX[i]! + 1, y + 4.5, {
          width: colsW[i]! - 2,
          align: "center",
          lineBreak: false,
        });
        if (i > 0) vLine(doc, colsX[i]!, y, y + TABLE_HEADER_H);
      }
      return y + TABLE_HEADER_H;
    };

    const drawItemRowShell = (rowY: number, rowH: number) => {
      hLine(doc, x0, rowY + rowH, formW);
      for (let i = 1; i < colsX.length; i++) {
        vLine(doc, colsX[i]!, rowY, rowY + rowH);
      }
    };

    const paintHeaderInsideBox = (y: number): number => {
      fillStroke(doc, x0, y, formW, TITLE_H, FILL.header);
      doc.font(FONTS.bold).fontSize(FS.title).fillColor(COLORS.text);
      doc.text("DELIVERY CHALLAN", x0, y + 4, {
        width: formW,
        align: "center",
        lineBreak: false,
      });
      y += TITLE_H;

      let bandH = cachedLetterheadH ?? 56;
      if (headerImage) {
        try {
          if (cachedLetterheadH == null) {
            bandH = Math.min(
              LETTERHEAD_MAX_H,
              measureFittedImageSize(
                doc,
                headerImage,
                formW - 2,
                LETTERHEAD_MAX_H,
                true,
              ).height,
            );
            cachedLetterheadH = bandH;
          }
          drawFittedImage(
            doc,
            headerImage,
            x0 + 1,
            y + 1,
            formW - 2,
            bandH,
            isBanner ? "left" : "center",
            true,
          );
        } catch {
          bandH = 48;
          cachedLetterheadH = bandH;
          doc.font(FONTS.bold).fontSize(11).fillColor(COLORS.text);
          doc.text(companyName, x0 + PAD, y + 16, { width: formW - PAD * 2 });
        }
      } else {
        bandH = 44;
        cachedLetterheadH = bandH;
        doc.font(FONTS.bold).fontSize(11).fillColor(COLORS.text);
        doc.text(companyName, x0 + PAD, y + 14, { width: formW - PAD * 2 });
      }
      hLine(doc, x0, y + bandH, formW);
      return y + bandH;
    };

    const paintMeta = (y: number): number => {
      const leftW = Math.round(formW * 0.54);
      const rightW = formW - leftW;
      const rightX = x0 + leftW;
      const textW = leftW - PAD * 2;
      const innerPad = 5;

      doc.font(FONTS.bold).fontSize(FS.body);
      const label = "Customer Name:";
      const labelW = doc.widthOfString(label);
      const bodyW = Math.max(textW - labelW - META_GAP, 48);
      const bodyH = doc.heightOfString(custText, {
        width: bodyW,
        lineGap: 0.6,
      });

      doc.font(FONTS.bold).fontSize(FS.meta);
      const metaW = Math.max(rightW - innerPad * 2, 80);
      let metaContentH = 0;
      const metaLineHs: number[] = [];
      for (const line of meta) {
        const vh = doc.heightOfString(line, { width: metaW, lineGap: 0.3 });
        const lh = Math.max(10, vh);
        metaLineHs.push(lh);
        metaContentH += lh + META_ROW_GAP;
      }
      if (meta.length) metaContentH -= META_ROW_GAP;
      const blockH = Math.max(
        bodyH + innerPad * 2,
        metaContentH + innerPad * 2,
        44,
      );

      vLine(doc, rightX, y, y + blockH);
      hLine(doc, x0, y + blockH, formW);

      doc.font(FONTS.bold).fontSize(FS.body).fillColor(COLORS.text);
      doc.text(label, x0 + PAD, y + innerPad, {
        width: labelW,
        lineBreak: false,
      });
      doc.text(custText, x0 + PAD + labelW + META_GAP, y + innerPad, {
        width: bodyW,
        lineGap: 0.6,
      });

      let my = y + innerPad;
      for (let i = 0; i < meta.length; i++) {
        doc.font(FONTS.bold).fontSize(FS.meta).fillColor(COLORS.text);
        doc.text(meta[i]!, rightX + innerPad, my, {
          width: metaW,
          lineGap: 0.3,
        });
        my += metaLineHs[i]! + META_ROW_GAP;
      }

      return y + blockH;
    };

    const drawFooterBlock = (y: number): number => {
      doc.font(FONTS.bold).fontSize(8).fillColor(COLORS.text);
      doc.text(ack, x0 + PAD, y + 5, {
        width: formW - PAD * 2,
        lineBreak: false,
      });
      y += ACK_H;
      hLine(doc, x0, y, formW);

      const midX = x0 + formW / 2;
      const sigW = formW / 2;
      vLine(doc, midX, y, y + SIG_H);

      doc.font(FONTS.bold).fontSize(8).fillColor(COLORS.text);
      doc.text("Receiver Stamp & Signature", x0 + PAD, y + SIG_H - 14, {
        width: sigW - PAD * 2,
        align: "center",
        lineBreak: false,
      });

      if (signatoryImage) {
        try {
          drawFittedImage(
            doc,
            signatoryImage,
            midX + 14,
            y + 4,
            sigW - 28,
            SIG_H - 30,
            "center",
          );
        } catch {
          // leave blank
        }
      }
      if (signatoryName) {
        doc.font(FONTS.bold).fontSize(FS.cell).fillColor(COLORS.text);
        doc.text(signatoryName, midX + PAD, y + SIG_H - 26, {
          width: sigW - PAD * 2,
          align: "center",
          lineBreak: false,
        });
      }
      doc.font(FONTS.bold).fontSize(8).fillColor(COLORS.text);
      doc.text("Authorised Signatory", midX + PAD, y + SIG_H - 14, {
        width: sigW - PAD * 2,
        align: "center",
        lineBreak: false,
      });

      return y + SIG_H;
    };

    const startFormPage = (withMeta: boolean): number => {
      formTop = MARGIN;
      let y = formTop;
      y = paintHeaderInsideBox(y);
      if (withMeta) y = paintMeta(y);
      y = drawTableHeader(y);
      return y;
    };

    const sealOuterBox = (endY: number) => {
      strokeRect(doc, x0, formTop, formW, Math.max(endY - formTop, 40));
    };

    const drawPreparedRowSlice = (
      row: PreparedLine,
      rowTop: number,
      startIdx: number,
      endIdx: number,
      sliceH: number,
      showMetaCols: boolean,
    ) => {
      const textW = itemW - PAD * 2;

      if (showMetaCols) {
        doc.font(FONTS.bold).fontSize(FS.cell).fillColor(COLORS.text);
        doc.text(
          String(row.index + 1),
          colsX[0]! + 1,
          centerTextY(rowTop, sliceH, 10),
          {
            width: COL.sr - 2,
            align: "center",
            lineBreak: false,
          },
        );
      }

      let ty = rowTop + PAD;
      for (let i = startIdx; i < endIdx; i++) {
        const size = i === 0 ? FS.body : FS.serial;
        doc.font(FONTS.bold).fontSize(size).fillColor(COLORS.text);
        doc.text(row.nameLines[i]!, colsX[1]! + PAD, ty, {
          width: textW,
          lineGap: 0.4,
        });
        ty += row.lineHeights[i]! + (i === 0 ? 1.2 : 0.35);
      }

      if (showMetaCols) {
        doc.font(FONTS.bold).fontSize(FS.cell).fillColor(COLORS.text);
        doc.text(
          row.qty,
          colsX[2]! + PAD / 2,
          centerTextY(rowTop, sliceH, row.qtyH),
          {
            width: COL.qty - PAD,
            align: "center",
          },
        );
        doc.text(
          row.remark,
          colsX[3]! + PAD / 2,
          centerTextY(rowTop, sliceH, row.remH),
          {
            width: COL.remark - PAD,
            align: "center",
          },
        );
      }

      drawItemRowShell(rowTop, sliceH);
    };

    let y = startFormPage(true);

    for (const row of prepared) {
      let lineIdx = 0;
      while (lineIdx < row.nameLines.length) {
        const isFirstSlice = lineIdx === 0;
        const minSliceH = isFirstSlice
          ? Math.max(ROW_MIN_H, row.qtyH + PAD * 2, row.remH + PAD * 2)
          : ROW_MIN_H;
        const availH = formBottom - y;

        if (isFirstSlice && row.rowH <= availH) {
          drawPreparedRowSlice(row, y, 0, row.nameLines.length, row.rowH, true);
          y += row.rowH;
          break;
        }

        let contentH = 0;
        let endIdx = lineIdx;
        while (endIdx < row.nameLines.length) {
          const step = row.lineHeights[endIdx]! + (endIdx === 0 ? 1.2 : 0.35);
          const nextH = Math.max(minSliceH, contentH + step + PAD * 2);
          if (nextH > availH) {
            break;
          }
          contentH += step;
          endIdx++;
        }

        if (endIdx === lineIdx) {
          sealOuterBox(y);
          doc.addPage();
          y = startFormPage(false);
          continue;
        }

        const sliceH = Math.max(minSliceH, contentH + PAD * 2);
        drawPreparedRowSlice(row, y, lineIdx, endIdx, sliceH, isFirstSlice);
        y += sliceH;
        lineIdx = endIdx;

        if (lineIdx < row.nameLines.length) {
          sealOuterBox(y);
          doc.addPage();
          y = startFormPage(false);
        }
      }
    }

    if (y + TOTAL_ROW_H + footerH > formBottom) {
      sealOuterBox(y);
      doc.addPage();
      y = startFormPage(false);
    }

    doc.rect(x0, y, formW, TOTAL_ROW_H).fillColor(FILL.total).fill();
    const totalText =
      dc.totalAmount != null
        ? formatTotalAmount(Number(dc.totalAmount))
        : "Total Amount - —";
    doc.font(FONTS.bold).fontSize(10).fillColor(COLORS.text);
    doc.text(totalText, x0 + PAD, y + 4, {
      width: formW - PAD * 2,
      align: "left",
      lineBreak: false,
    });
    hLine(doc, x0, y + TOTAL_ROW_H, formW);
    y += TOTAL_ROW_H;

    y = drawFooterBlock(y);
    sealOuterBox(y);

    doc.end();
  });
}
