import { formatTermsDisplayLines, orgSetting } from "../quotation-letter-common.mts";
import { SPACING } from "./constants/index.mts";
import { measureAddressCardsHeight, paintAddressCards } from "./components/addressCards.mts";
import { measureCompactTermsHeight, paintCompactTerms } from "./components/compactTerms.mts";
import { measureSellerMetaHeight, paintSellerMetaBlock } from "./components/invoiceSellerMeta.mts";
import {
  drawInvoiceTable,
  measureAmountInWordsHeight,
  measureInvoiceTableHeight,
  paintAmountInWords,
} from "./components/invoiceTable.mts";
import { measureInlineSubjectHeight, paintInlineSubject } from "./components/inlineSubject.mts";
import { measureQuoteFooterHeight, paintQuoteFooter } from "./components/quoteFooter.mts";
import {
  buildAddressCards,
  buildQuotationCustomerAddressLines,
  buildQuoteMetaCells,
  buildQuotationSellerLines,
  isGstEnabledForQuote,
} from "../export-dataBuilders.mts";
import { quoteColumnVisibility } from "../quote-columns.mts";
import {
  buildBankDetailRowsForAccount,
  resolveBankAccounts,
  type FromSignOff,
} from "../from-signoff.mts";
import { contentBottom } from "./utils/pagination.mts";
import { createLayoutState, renderBlock } from "./utils/sectionRenderer.mts";
import type { PDFDoc, PdfContext } from "./types.mts";
import { FONTS, FONT_SIZES, COLORS } from "./constants/index.mts";
import {
  quotationPdfDocumentTitle,
  quotationPdfShowsAddressCards,
  quotationPdfShowsBankDetails,
  quotationPdfUsesCustomerAddress,
} from "./document-type.mts";

const COMPACT_BLOCK_GAP = 3;

function quotationFromSignOff(
  quotation: PdfContext["quotation"],
): FromSignOff {
  return {
    fromName: quotation.fromName ?? null,
    fromTitle: quotation.fromTitle ?? null,
    fromPhone: quotation.fromPhone ?? null,
    fromEmail: quotation.fromEmail ?? null,
  };
}

function estimateBodyHeight(
  doc: PDFDoc,
  ctx: PdfContext,
  blockGap: number,
  termLines: string[],
  hasFooter: boolean,
  leftBankRows: ReturnType<typeof buildBankDetailRowsForAccount>,
  rightBankRows: ReturnType<typeof buildBankDetailRowsForAccount>,
  pan: string,
  companyName: string,
  from: FromSignOff,
): number {
  const { pageW, quotation, organization, settings, customerLines, letter } = ctx;
  const documentType = ctx.documentType;
  const compact = false;
  const gstEnabled = isGstEnabledForQuote(quotation, settings);
  const colVis = quoteColumnVisibility(quotation, settings);
  const showAddressCards = quotationPdfShowsAddressCards(documentType);
  const addressCards = showAddressCards
    ? buildAddressCards(quotation, customerLines, gstEnabled)
    : [];
  const sellerLines = quotationPdfUsesCustomerAddress(documentType)
    ? buildQuotationCustomerAddressLines(quotation)
    : buildQuotationSellerLines(organization, settings, gstEnabled, {
        email: quotation.fromEmail,
        phone: quotation.fromPhone,
      });
  const customerHeading = quotationPdfUsesCustomerAddress(documentType) ? "To:" : undefined;
  const metaCells = buildQuoteMetaCells(quotation, {
    gstEnabled,
    includeTaxType: true,
    includeCurrency: true,
    includePlaceOfSupply: false,
  });
  const tableOptions = { compact };

  const sellerMetaGap = compact ? 0 : blockGap;
  let total =
    measureSellerMetaHeight(doc, pageW, sellerLines, metaCells, compact, customerHeading) + sellerMetaGap;
  if (showAddressCards) {
    total += measureAddressCardsHeight(doc, pageW, addressCards) + blockGap;
  }

  const subject = letter.subject?.trim().replace(/\s+/g, " ");
  if (subject) {
    total += measureInlineSubjectHeight(doc, pageW, subject, compact) + blockGap;
  }

  total +=
    measureInvoiceTableHeight(
      doc,
      pageW,
      quotation,
      letter.defaultUom,
      colVis,
      tableOptions,
    ) + blockGap;
  const qAny = quotation as any;
  const hasBuybacks = Array.isArray(qAny.buybacks) && qAny.buybacks.length > 0;
  const buybackTotal = hasBuybacks ? Math.abs(Number(qAny.buybackTotal ?? 0)) : 0;
  const grandTotalNum = Number(quotation.grandTotal ?? 0);
  const customerCreditDue = hasBuybacks
    ? Math.max(0, Math.round((buybackTotal - grandTotalNum) * 100) / 100)
    : 0;
  const effectiveWordsAmount =
    customerCreditDue > 0
      ? customerCreditDue
      : hasBuybacks
        ? Math.max(0, Number(qAny.payableAmount ?? Math.max(0, grandTotalNum - buybackTotal)))
        : grandTotalNum;
  total += measureAmountInWordsHeight(doc, pageW, effectiveWordsAmount, compact) + blockGap;

  if (termLines.length > 0) {
    total += measureCompactTermsHeight(doc, pageW, termLines, { compact }) + blockGap;
  }

  if (hasFooter) {
    total += measureQuoteFooterHeight(
      doc,
      pageW,
      leftBankRows,
      rightBankRows,
      pan,
      companyName,
      from,
      compact,
    );
  }

  return total;
}

function resolveBlockGap(doc: PDFDoc, ctx: PdfContext, startY: number): number {
  const { settings, quotation, organization, documentType } = ctx;
  const termsText =
    quotation.terms?.trim() || orgSetting(settings, "quotationDefaultTerms") || "";
  const termLines = formatTermsDisplayLines(termsText);
  const accounts = resolveBankAccounts(settings);
  const leftBankRows = quotationPdfShowsBankDetails(documentType) && accounts[0]
    ? buildBankDetailRowsForAccount(accounts[0])
    : [];
  const rightBankRows = quotationPdfShowsBankDetails(documentType) && accounts[1]
    ? buildBankDetailRowsForAccount(accounts[1])
    : [];
  const pan = orgSetting(settings, "pan");
  const from = quotationFromSignOff(quotation);
  const companyName = organization.name?.trim() || "Racca Infotech";
  const hasFooter =
    leftBankRows.length > 0 || rightBankRows.length > 0 || Boolean(pan) || Boolean(from.fromName);

  const normalGap = SPACING.blockGap;
  const available = contentBottom(doc) - startY;
  const normalHeight = estimateBodyHeight(
    doc,
    ctx,
    normalGap,
    termLines,
    hasFooter,
    leftBankRows,
    rightBankRows,
    pan,
    companyName,
    from,
  );

  if (normalHeight <= available) return normalGap;
  return COMPACT_BLOCK_GAP;
}

export function renderQuotationBody(ctx: PdfContext): void {
  const {
    doc,
    pageW,
    quotation,
    organization,
    letter,
    redrawPageTop,
    customerLines,
    settings,
  } = ctx;

  let startY = redrawPageTop();
  const compact = false;
  doc.font(FONTS.bold).fontSize(compact ? 11 : FONT_SIZES.documentTitle).fillColor(COLORS.text);
  const documentTitle = quotationPdfDocumentTitle(ctx.documentType);
  const titleHeight = doc.heightOfString(documentTitle, { width: pageW, align: "center" });
  doc.text(documentTitle, 0, startY, { width: doc.page.width, align: "center" });
  startY += titleHeight + (compact ? 2 : SPACING.blockGap);
  const gstEnabled = isGstEnabledForQuote(quotation, settings);
  const colVis = quoteColumnVisibility(quotation, settings);
  const blockGap = compact
    ? 1
    : quotation.lineItems.length >= 10
      ? COMPACT_BLOCK_GAP
      : resolveBlockGap(doc, ctx, startY);
  let state = createLayoutState(doc, startY, pageW, redrawPageTop);

  const showAddressCards = quotationPdfShowsAddressCards(ctx.documentType);
  const addressCards = showAddressCards
    ? buildAddressCards(quotation, customerLines, gstEnabled)
    : [];
  const sellerLines = quotationPdfUsesCustomerAddress(ctx.documentType)
    ? buildQuotationCustomerAddressLines(quotation)
    : buildQuotationSellerLines(organization, settings, gstEnabled, {
        email: quotation.fromEmail,
        phone: quotation.fromPhone,
      });
  const customerHeading = quotationPdfUsesCustomerAddress(ctx.documentType) ? "To:" : undefined;
  const metaCells = buildQuoteMetaCells(quotation, {
    gstEnabled,
    includeTaxType: true,
    includeCurrency: true,
    includePlaceOfSupply: false,
  });
  const sellerMetaGap = compact ? 0 : blockGap;
  state = renderBlock(
    state,
    (d) => measureSellerMetaHeight(d, pageW, sellerLines, metaCells, compact, customerHeading),
    (d, y) => paintSellerMetaBlock(d, y, pageW, sellerLines, metaCells, compact, customerHeading),
    sellerMetaGap,
  );

  if (showAddressCards) {
    state = renderBlock(
      state,
      (d) => measureAddressCardsHeight(d, pageW, addressCards),
      (d, y) => paintAddressCards(d, y, pageW, addressCards),
      blockGap,
    );
  }

  const subject = letter.subject?.trim().replace(/\s+/g, " ");
  if (subject) {
    state = renderBlock(
      state,
      (d) => measureInlineSubjectHeight(d, pageW, subject, compact),
      (d, y) => paintInlineSubject(d, y, pageW, subject, compact),
      blockGap,
    );
  }

  {
    let y = state.y;
    y = drawInvoiceTable(
      doc,
      y,
      pageW,
      quotation,
      redrawPageTop,
      letter.defaultUom,
      colVis,
      { compact },
    );
    state = { ...state, y: y + blockGap };
  }

  const qAny = quotation as any;
  const hasBuybacks = Array.isArray(qAny.buybacks) && qAny.buybacks.length > 0;
  const buybackTotal = hasBuybacks ? Math.abs(Number(qAny.buybackTotal ?? 0)) : 0;
  const grandTotalNum = Number(quotation.grandTotal ?? 0);
  const customerCreditDue = hasBuybacks
    ? Math.max(0, Math.round((buybackTotal - grandTotalNum) * 100) / 100)
    : 0;
  const effectiveWordsAmount =
    customerCreditDue > 0
      ? customerCreditDue
      : hasBuybacks
        ? Math.max(0, Number(qAny.payableAmount ?? Math.max(0, grandTotalNum - buybackTotal)))
        : grandTotalNum;
  const amountWordsLabel =
    customerCreditDue > 0
      ? "Customer Credit / Refund Due (in words):"
      : undefined;
  state = renderBlock(
    state,
    (d) => measureAmountInWordsHeight(d, pageW, effectiveWordsAmount, compact),
    (d, y) => paintAmountInWords(d, y, pageW, effectiveWordsAmount, compact, amountWordsLabel),
    blockGap,
  );

  const termsText =
    quotation.terms?.trim() || orgSetting(settings, "quotationDefaultTerms") || "";
  const termLines = formatTermsDisplayLines(termsText);
  const accounts = resolveBankAccounts(settings);
  const leftBankRows = quotationPdfShowsBankDetails(ctx.documentType) && accounts[0]
    ? buildBankDetailRowsForAccount(accounts[0])
    : [];
  const rightBankRows = quotationPdfShowsBankDetails(ctx.documentType) && accounts[1]
    ? buildBankDetailRowsForAccount(accounts[1])
    : [];
  const pan = orgSetting(settings, "pan");
  const from = quotationFromSignOff(quotation);
  const companyName = organization.name?.trim() || "Racca Infotech";
  const hasFooter =
    leftBankRows.length > 0 ||
    rightBankRows.length > 0 ||
    Boolean(pan) ||
    Boolean(from.fromName || from.fromTitle || from.fromPhone || from.fromEmail);

  const termsHeight =
    termLines.length > 0
      ? measureCompactTermsHeight(doc, pageW, termLines, { compact })
      : 0;
  const footerHeight = hasFooter
    ? measureQuoteFooterHeight(
        doc,
        pageW,
        leftBankRows,
        rightBankRows,
        pan,
        companyName,
        from,
        compact,
      )
    : 0;
  const closingGap = termLines.length > 0 && hasFooter ? blockGap : 0;
  const closingHeight = termsHeight + closingGap + footerHeight;
  const freshPageCapacity = contentBottom(doc) - startY;

  // Avoid an orphan bank/sign-off block on an otherwise empty continuation page.
  // If the complete closing section fits on a fresh page, move Terms with it.
  if (
    closingHeight > 0 &&
    closingHeight <= freshPageCapacity &&
    state.y + closingHeight > contentBottom(doc)
  ) {
    doc.addPage();
    state = { ...state, y: redrawPageTop() };
  }

  if (termLines.length > 0) {
    state = renderBlock(
      state,
      () => termsHeight,
      (d, y) => paintCompactTerms(d, y, pageW, termLines, { compact }),
      hasFooter ? blockGap : 0,
    );
  }

  if (hasFooter) {
    state = renderBlock(
      state,
      () => footerHeight,
      (d, y) =>
        paintQuoteFooter(
          d,
          y,
          pageW,
          leftBankRows,
          rightBankRows,
          pan,
          companyName,
          from,
          redrawPageTop,
          compact,
        ),
      0,
    );
  }
}
