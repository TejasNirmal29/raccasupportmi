import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import { COLORS, FONTS, FONT_SIZES } from "../constants/index.mts";
import { contentLeft } from "../utils/pagination.mts";
import type { PDFDoc } from "../types.mts";

const LABEL_VALUE_GAP = 6;
const SUBJECT_PAD_Y = 5;
const SUBJECT_SIZE = FONT_SIZES.sectionTitle;

function measureLabelWidth(doc: PDFDoc): number {
  doc.font(FONTS.bold).fontSize(SUBJECT_SIZE);
  return doc.widthOfString(QUOTATION_EXPORT_SECTIONS.subjectLabel) + LABEL_VALUE_GAP;
}

export function measureInlineSubjectHeight(doc: PDFDoc, pageW: number, subject: string): number {
  const labelWidth = measureLabelWidth(doc);
  doc.font(FONTS.bold).fontSize(SUBJECT_SIZE);
  const textH = doc.heightOfString(subject, {
    width: pageW - labelWidth,
    lineGap: 1.5,
  });
  return textH + SUBJECT_PAD_Y * 2;
}

export function paintInlineSubject(
  doc: PDFDoc,
  y: number,
  pageW: number,
  subject: string,
): number {
  const x0 = contentLeft();
  const labelWidth = measureLabelWidth(doc);
  const valueW = pageW - labelWidth;
  const textY = y + SUBJECT_PAD_Y;

  doc.font(FONTS.bold).fontSize(SUBJECT_SIZE).fillColor(COLORS.text);
  doc.text(QUOTATION_EXPORT_SECTIONS.subjectLabel, x0, textY + 1, {
    width: labelWidth,
    lineBreak: false,
  });
  doc.font(FONTS.bold).fontSize(SUBJECT_SIZE).fillColor(COLORS.text);
  doc.text(subject, x0 + labelWidth, textY, { width: valueW, lineGap: 1.5 });

  const textH = doc.heightOfString(subject, { width: valueW, lineGap: 1.5 });
  return y + textH + SUBJECT_PAD_Y * 2;
}
