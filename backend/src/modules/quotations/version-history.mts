import type {
  BuybackCollectionStatus,
  QuotationStatus,
  QuotationVersionChangeType,
} from "@prisma/client.ts";
import { Prisma } from "@prisma/client.ts";

type TxClient = Prisma.TransactionClient;

export interface QuotationSnapshotLineItem {
  id: string;
  sortOrder: number;
  lineType: string;
  productId: string | null;
  description: string;
  sku: string | null;
  hsnSac: string | null;
  uom: string | null;
  quantity: number;
  unitPrice: number;
  purchasePrice?: number | null;
  discountPercent: number;
  taxableAmount: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
  warrantyMonths: number | null;
  warrantyNotes: string | null;
  internalNote?: string | null;
}

export interface QuotationSnapshotBuyback {
  id: string;
  sortOrder: number;
  productId: string | null;
  productName: string;
  sku: string | null;
  quantity: number;
  totalCost: number;
  remarks: string | null;
  collectionStatus: BuybackCollectionStatus;
}

export interface QuotationSnapshot {
  header: {
    quoteNo: string;
    customerId: string;
    branchId: string;
    status: QuotationStatus;
    issueDate: string;
    validUntil: string;
    placeOfSupply: string | null;
    isInterState: boolean;
    gstEnabled: boolean;
    showSkuHsn: boolean;
    showUom: boolean;
    showDiscount: boolean;
    pricingMode: string;
    combinedProductTotal: number | null;
    companyGstState: string | null;
    companyGstin: string | null;
    billingCompanyName: string | null;
    billingContactName: string | null;
    billingPhone: string | null;
    billingAddress: string | null;
    billingCity: string | null;
    billingState: string | null;
    billingPincode: string | null;
    billingGstNumber: string | null;
    shippingSameAsBilling: boolean;
    shippingCompanyName: string | null;
    shippingContactName: string | null;
    shippingPhone: string | null;
    shippingAddress: string | null;
    shippingCity: string | null;
    shippingState: string | null;
    shippingPincode: string | null;
    shippingGstNumber: string | null;
    terms: string | null;
    termsCategory: string | null;
    notes: string | null;
    fromName: string | null;
    fromTitle: string | null;
    fromPhone: string | null;
    fromEmail: string | null;
    referenceNo: string | null;
    currency: string | null;
    salespersonUserId: string | null;
    revisedFromId: string | null;
  };
  totals: {
    subtotal: number;
    discountTotal: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxTotal: number;
    grandTotal: number;
    buybackTotal: number;
    payableAmount: number;
  };
  lineItems: QuotationSnapshotLineItem[];
  buybacks: QuotationSnapshotBuyback[];
}

export type QuotationTimelineEntry =
  | {
      kind: "version";
      id: string;
      versionNumber: number;
      changeType: QuotationVersionChangeType;
      summary: string | null;
      actorName: string | null;
      createdAt: string;
    }
  | {
      kind: "status";
      id: string;
      fromStatus: QuotationStatus | null;
      toStatus: QuotationStatus;
      note: string | null;
      actorName: string | null;
      createdAt: string;
    }
  | {
      kind: "buyback";
      id: string;
      buybackItemId: string | null;
      productName: string;
      fromStatus: BuybackCollectionStatus | null;
      toStatus: BuybackCollectionStatus;
      isBaseline: boolean;
      actorName: string | null;
      createdAt: string;
    };

function num(v: unknown): number {
  if (v === null || v === undefined) return 0;
  return Number(v);
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  return Number(v);
}

function dateIso(v: Date | string): string {
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export function buildQuotationSnapshot(quote: {
  quoteNo: string;
  customerId: string;
  branchId: string;
  status: QuotationStatus;
  issueDate: Date | string;
  validUntil: Date | string;
  subtotal: unknown;
  discountTotal: unknown;
  cgstAmount: unknown;
  sgstAmount: unknown;
  igstAmount: unknown;
  taxTotal: unknown;
  grandTotal: unknown;
  buybackTotal?: unknown;
  payableAmount?: unknown;
  placeOfSupply: string | null;
  isInterState: boolean;
  gstEnabled: boolean;
  showSkuHsn: boolean;
  showUom: boolean;
  showDiscount: boolean;
  pricingMode: string;
  combinedProductTotal: unknown;
  companyGstState: string | null;
  companyGstin: string | null;
  billingCompanyName: string | null;
  billingContactName: string | null;
  billingPhone: string | null;
  billingAddress: string | null;
  billingCity: string | null;
  billingState: string | null;
  billingPincode: string | null;
  billingGstNumber: string | null;
  shippingSameAsBilling: boolean;
  shippingCompanyName: string | null;
  shippingContactName: string | null;
  shippingPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPincode: string | null;
  shippingGstNumber: string | null;
  terms: string | null;
  termsCategory: string | null;
  notes: string | null;
  fromName: string | null;
  fromTitle: string | null;
  fromPhone: string | null;
  fromEmail: string | null;
  referenceNo: string | null;
  currency: string | null;
  salespersonUserId: string | null;
  revisedFromId?: string | null;
  lineItems: Array<{
    id: string;
    sortOrder: number;
    lineType: string;
    productId: string | null;
    description: string;
    sku: string | null;
    hsnSac: string | null;
    uom: string | null;
    quantity: unknown;
    unitPrice: unknown;
    purchasePrice: unknown;
    discountPercent: unknown;
    taxableAmount: unknown;
    gstRate: unknown;
    cgst: unknown;
    sgst: unknown;
    igst: unknown;
    lineTotal: unknown;
    warrantyMonths: number | null;
    warrantyNotes: string | null;
    internalNote: string | null;
  }>;
  buybacks?: Array<{
    id: string;
    sortOrder: number;
    productId: string | null;
    productName: string;
    sku: string | null;
    quantity: unknown;
    totalCost: unknown;
    remarks: string | null;
    collectionStatus: BuybackCollectionStatus;
  }>;
}): QuotationSnapshot {
  return {
    header: {
      quoteNo: quote.quoteNo,
      customerId: quote.customerId,
      branchId: quote.branchId,
      status: quote.status,
      issueDate: dateIso(quote.issueDate),
      validUntil: dateIso(quote.validUntil),
      placeOfSupply: quote.placeOfSupply ?? null,
      isInterState: Boolean(quote.isInterState),
      gstEnabled: Boolean(quote.gstEnabled),
      showSkuHsn: Boolean(quote.showSkuHsn),
      showUom: Boolean(quote.showUom),
      showDiscount: Boolean(quote.showDiscount),
      pricingMode: quote.pricingMode,
      combinedProductTotal: numOrNull(quote.combinedProductTotal),
      companyGstState: quote.companyGstState ?? null,
      companyGstin: quote.companyGstin ?? null,
      billingCompanyName: quote.billingCompanyName ?? null,
      billingContactName: quote.billingContactName ?? null,
      billingPhone: quote.billingPhone ?? null,
      billingAddress: quote.billingAddress ?? null,
      billingCity: quote.billingCity ?? null,
      billingState: quote.billingState ?? null,
      billingPincode: quote.billingPincode ?? null,
      billingGstNumber: quote.billingGstNumber ?? null,
      shippingSameAsBilling: Boolean(quote.shippingSameAsBilling),
      shippingCompanyName: quote.shippingCompanyName ?? null,
      shippingContactName: quote.shippingContactName ?? null,
      shippingPhone: quote.shippingPhone ?? null,
      shippingAddress: quote.shippingAddress ?? null,
      shippingCity: quote.shippingCity ?? null,
      shippingState: quote.shippingState ?? null,
      shippingPincode: quote.shippingPincode ?? null,
      shippingGstNumber: quote.shippingGstNumber ?? null,
      terms: quote.terms ?? null,
      termsCategory: quote.termsCategory ?? null,
      notes: quote.notes ?? null,
      fromName: quote.fromName ?? null,
      fromTitle: quote.fromTitle ?? null,
      fromPhone: quote.fromPhone ?? null,
      fromEmail: quote.fromEmail ?? null,
      referenceNo: quote.referenceNo ?? null,
      currency: quote.currency ?? null,
      salespersonUserId: quote.salespersonUserId ?? null,
      revisedFromId: quote.revisedFromId ?? null,
    },
    totals: {
      subtotal: num(quote.subtotal),
      discountTotal: num(quote.discountTotal),
      cgstAmount: num(quote.cgstAmount),
      sgstAmount: num(quote.sgstAmount),
      igstAmount: num(quote.igstAmount),
      taxTotal: num(quote.taxTotal),
      grandTotal: num(quote.grandTotal),
      buybackTotal: num(quote.buybackTotal),
      payableAmount: num(quote.payableAmount),
    },
    lineItems: [...(Array.isArray(quote.lineItems) ? quote.lineItems : [])]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((li) => ({
        id: li.id,
        sortOrder: li.sortOrder,
        lineType: li.lineType,
        productId: li.productId ?? null,
        description: li.description,
        sku: li.sku ?? null,
        hsnSac: li.hsnSac ?? null,
        uom: li.uom ?? null,
        quantity: num(li.quantity),
        unitPrice: num(li.unitPrice),
        purchasePrice: numOrNull(li.purchasePrice),
        discountPercent: num(li.discountPercent),
        taxableAmount: num(li.taxableAmount),
        gstRate: num(li.gstRate),
        cgst: num(li.cgst),
        sgst: num(li.sgst),
        igst: num(li.igst),
        lineTotal: num(li.lineTotal),
        warrantyMonths: li.warrantyMonths ?? null,
        warrantyNotes: li.warrantyNotes ?? null,
        internalNote: li.internalNote ?? null,
      })),
    buybacks: [...(Array.isArray(quote.buybacks) ? quote.buybacks : [])]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((b) => ({
        id: b.id,
        sortOrder: b.sortOrder,
        productId: b.productId ?? null,
        productName: b.productName,
        sku: b.sku ?? null,
        quantity: num(b.quantity),
        totalCost: num(b.totalCost),
        remarks: b.remarks ?? null,
        collectionStatus: b.collectionStatus,
      })),
  };
}

function normalizeForContentCompare(snapshot: QuotationSnapshot) {
  const { status: _status, ...headerWithoutStatus } = snapshot.header;
  return {
    header: headerWithoutStatus,
    totals: snapshot.totals,
    lineItems: snapshot.lineItems.map(({ id: _id, ...rest }) => rest),
    buybacks: snapshot.buybacks.map(({ id: _id, ...rest }) => rest),
  };
}

export function hasQuotationContentChanges(
  before: QuotationSnapshot,
  after: QuotationSnapshot,
): boolean {
  return (
    JSON.stringify(normalizeForContentCompare(before)) !==
    JSON.stringify(normalizeForContentCompare(after))
  );
}

export function redactQuotationSnapshot(
  snapshot: QuotationSnapshot,
  canEdit: boolean,
): QuotationSnapshot {
  if (canEdit) return snapshot;
  return {
    ...snapshot,
    lineItems: (snapshot.lineItems ?? []).map((li) => {
      const { purchasePrice: _pp, internalNote: _in, ...rest } = li;
      return rest;
    }),
  };
}

export async function captureQuotationVersionInTx(
  tx: TxClient,
  params: {
    quotationId: string;
    changeType: QuotationVersionChangeType;
    snapshot: QuotationSnapshot;
    summary?: string | null;
    actorUserId?: string | null;
    actorTechId?: string | null;
    actorName?: string | null;
  },
) {
  // Per-quotation transaction-scoped advisory lock ensures concurrency-safe version numbering
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`quotation_version:${params.quotationId}`}))`;

  const latest = await tx.quotationVersion.findFirst({
    where: { quotationId: params.quotationId },
    orderBy: { versionNumber: "desc" },
    select: { versionNumber: true },
  });
  const nextVersion = (latest?.versionNumber ?? 0) + 1;

  return tx.quotationVersion.create({
    data: {
      quotationId: params.quotationId,
      versionNumber: nextVersion,
      changeType: params.changeType,
      summary: params.summary ?? null,
      snapshot: params.snapshot as unknown as Prisma.InputJsonValue,
      changedByUserId: params.actorUserId ?? null,
      changedByTechId: params.actorTechId ?? null,
      changedByName: params.actorName ?? null,
    },
  });
}

export function buildQuotationTimeline(params: {
  versions: Array<{
    id: string;
    versionNumber: number;
    changeType: QuotationVersionChangeType;
    summary: string | null;
    changedByName: string | null;
    createdAt: Date | string;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: QuotationStatus | null;
    toStatus: QuotationStatus;
    note: string | null;
    changedByName: string | null;
    createdAt: Date | string;
  }>;
  buybackEvents: Array<{
    id: string;
    buybackItemId: string | null;
    productName: string;
    fromStatus: BuybackCollectionStatus | null;
    toStatus: BuybackCollectionStatus;
    isBaseline: boolean;
    actorName: string | null;
    createdAt: Date | string;
  }>;
}): QuotationTimelineEntry[] {
  const entries: QuotationTimelineEntry[] = [
    ...params.versions.map((v) => ({
      kind: "version" as const,
      id: v.id,
      versionNumber: v.versionNumber,
      changeType: v.changeType,
      summary: v.summary,
      actorName: v.changedByName,
      createdAt: dateIso(v.createdAt),
    })),
    ...params.statusHistory.map((s) => ({
      kind: "status" as const,
      id: s.id,
      fromStatus: s.fromStatus,
      toStatus: s.toStatus,
      note: s.note,
      actorName: s.changedByName,
      createdAt: dateIso(s.createdAt),
    })),
    ...params.buybackEvents.map((b) => ({
      kind: "buyback" as const,
      id: b.id,
      buybackItemId: b.buybackItemId,
      productName: b.productName,
      fromStatus: b.fromStatus,
      toStatus: b.toStatus,
      isBaseline: b.isBaseline,
      actorName: b.actorName,
      createdAt: dateIso(b.createdAt),
    })),
  ];

  const kindOrder: Record<QuotationTimelineEntry["kind"], number> = {
    version: 3,
    status: 2,
    buyback: 1,
  };

  return entries.sort((a, b) => {
    const timeDiff =
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    if (a.kind === "version" && b.kind === "version") {
      return b.versionNumber - a.versionNumber;
    }
    return kindOrder[b.kind] - kindOrder[a.kind];
  });
}
