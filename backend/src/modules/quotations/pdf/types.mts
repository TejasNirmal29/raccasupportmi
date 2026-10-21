import type PDFDocument from "pdfkit";
import type { QuotationPdfContext } from "../interface.mts";
import type { resolveLetterContent } from "../quotation-letter-common.mts";
import type { QuotationPdfDocumentType } from "./document-type.mts";

export type PDFDoc = InstanceType<typeof PDFDocument>;
export type ColAlign = "left" | "right" | "center";
export type TableCol = {
  key?: string;
  text: string;
  width: number;
  align?: ColAlign;
  /** Clip with ellipsis (numeric cells). Description wraps instead. */
  ellipsis?: boolean;
};
export type KvRow = { label: string; value: string };
export type RedrawPageTop = () => number;
export type AddressCardData = { title: string; lines: string[] };

export type LetterContent = ReturnType<typeof resolveLetterContent>;

export type PdfContext = {
  doc: PDFDoc;
  pageW: number;
  quotation: QuotationPdfContext["quotation"];
  organization: QuotationPdfContext["organization"];
  settings: Record<string, unknown>;
  letter: LetterContent;
  redrawPageTop: RedrawPageTop;
  customerLines: string[];
  documentType: QuotationPdfDocumentType;
};
