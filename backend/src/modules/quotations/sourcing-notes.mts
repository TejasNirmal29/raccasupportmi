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
    internalNote: { not: null },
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
  note: string;
  purchasePrice: number | null;
  quoteNo: string;
  issueDate: Date;
  updatedAt: Date;
}

/** Remove blank legacy notes and return only a bounded, newest-first history. */
export function mapProductSourcingNoteRows(
  rows: ProductSourcingNoteRow[],
  limit = 10,
): ProductSourcingNoteReference[] {
  return rows
    .filter((row) => Boolean(row.internalNote?.trim()))
    .slice(0, limit)
    .map((row) => ({
      note: row.internalNote!.trim(),
      purchasePrice:
        row.purchasePrice == null ? null : Number(row.purchasePrice),
      quoteNo: row.quotation.quoteNo,
      issueDate: row.quotation.issueDate,
      updatedAt: row.updatedAt,
    }));
}
