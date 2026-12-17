import type { Prisma } from "@prisma/client.ts";

export interface ProductSourcingNoteScope {
  productId: string;
  branchId?: string | { in: string[] };
  createdByTechId?: string;
  excludeQuotationId?: string;
}

/** Keep note history within the same quotation visibility boundary as quotes. */
export function buildProductSourcingNoteWhere(
  scope: ProductSourcingNoteScope,
): Prisma.QuotationLineItemWhereInput {
  const quotationWhere: Prisma.QuotationWhereInput = {
    isDeleted: false,
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
    ...(scope.createdByTechId
      ? { createdByTechId: scope.createdByTechId }
      : {}),
    ...(scope.excludeQuotationId
      ? { id: { not: scope.excludeQuotationId } }
      : {}),
  };

  return {
    productId: scope.productId,
    OR: [
      { internalNote: { not: null } },
      { purchasePrice: { not: null } },
    ],
    quotation: { is: quotationWhere },
  };
}

export interface ProductSourcingNoteRow {
  internalNote: string | null;
  purchasePrice: number | { toString(): string } | null;
  updatedAt: Date;
  quotation: {
    quoteNo: string;
    issueDate: Date;
  };
}

export interface ProductSourcingNoteReference {
  note: string | null;
  purchasePrice: number | null;
  quoteNo: string;
  issueDate: Date;
  updatedAt: Date;
}

/** Remove blank-note rows without a purchase price and return a bounded, newest-first history. */
export function mapProductSourcingNoteRows(
  rows: ProductSourcingNoteRow[],
  limit = 10,
): ProductSourcingNoteReference[] {
  const mapped: ProductSourcingNoteReference[] = [];

  for (const row of rows) {
    const note = row.internalNote?.trim() || null;
    const rawPrice =
      row.purchasePrice == null ? null : Number(row.purchasePrice);
    const purchasePrice =
      rawPrice != null && Number.isFinite(rawPrice) ? rawPrice : null;

    if (note === null && purchasePrice === null) {
      continue;
    }

    mapped.push({
      note,
      purchasePrice,
      quoteNo: row.quotation.quoteNo,
      issueDate: row.quotation.issueDate,
      updatedAt: row.updatedAt,
    });

    if (mapped.length >= limit) {
      break;
    }
  }

  return mapped;
}
