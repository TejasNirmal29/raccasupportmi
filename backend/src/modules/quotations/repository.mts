import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  IQuotation,
  QuotationFilters,
  PaginatedQuotations,
} from "./interface.mts";
import { buildQuotationSearchFilter } from "./quotation-search.mts";
import {
  buildProductSourcingNoteWhere,
  mapProductSourcingNoteRows,
  type ProductSourcingNoteReference,
  type ProductSourcingNoteScope,
} from "./sourcing-notes.mts";

function dec(v: Prisma.Decimal | number | null | undefined): number {
  if (v == null) return 0;
  return typeof v === "number" ? v : Number(v);
}

/** Full graph for detail / export / mutations. */
const quotationInclude = {
  customer: {
    select: {
      id: true,
      customerId: true,
      companyName: true,
      pocName: true,
      pocPhone: true,
      secondaryPocName: true,
      secondaryPocPhone: true,
      pocEmail: true,
      city: true,
      address: true,
      gstNumber: true,
    },
  },
  branch: {
    select: {
      id: true,
      name: true,
      code: true,
      address: true,
      city: true,
      state: true,
      pincode: true,
      gstin: true,
    },
  },
  lineItems: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: { select: { id: true, name: true, sku: true } },
    },
  },
  buybacks: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: { select: { id: true, name: true, sku: true } },
      collectedByUser: { select: { id: true, name: true } },
    },
  },
  buybackAllocation: {
    select: {
      id: true,
      customerPoId: true,
      allocatedAmount: true,
      allocatedAt: true,
    },
  },
  statusHistory: { orderBy: { createdAt: "asc" as const } },
  comments: { orderBy: { createdAt: "asc" as const } },
  attachments: { orderBy: { createdAt: "desc" as const } },
  approvals: { orderBy: { createdAt: "desc" as const } },
  purchaseEnquiry: {
    select: { id: true, enqNo: true, status: true },
  },
} satisfies Prisma.QuotationInclude;

/** Slim include for list endpoints — avoids history/comments/attachments. */
const quotationListInclude = {
  customer: {
    select: {
      id: true,
      customerId: true,
      companyName: true,
      pocName: true,
      pocPhone: true,
      gstNumber: true,
    },
  },
  branch: {
    select: { id: true, name: true, code: true },
  },
  lineItems: {
    orderBy: { sortOrder: "asc" as const },
    select: {
      id: true,
      sortOrder: true,
      description: true,
      quantity: true,
      unitPrice: true,
      lineTotal: true,
      gstRate: true,
    },
  },
  approvals: {
    select: { id: true, status: true },
    orderBy: { createdAt: "desc" as const },
    take: 5,
  },
} satisfies Prisma.QuotationInclude;

function mapQuotation(row: any): IQuotation {
  return {
    ...row,
    subtotal: dec(row.subtotal),
    discountTotal: dec(row.discountTotal),
    cgstAmount: dec(row.cgstAmount),
    sgstAmount: dec(row.sgstAmount),
    igstAmount: dec(row.igstAmount),
    taxTotal: dec(row.taxTotal),
    grandTotal: dec(row.grandTotal),
    lineItems: (row.lineItems ?? []).map((li: any) => ({
      ...li,
      quantity: dec(li.quantity),
      unitPrice: dec(li.unitPrice),
      purchasePrice:
        li.purchasePrice != null ? dec(li.purchasePrice) : null,
      discountPercent: dec(li.discountPercent),
      taxableAmount: dec(li.taxableAmount),
      gstRate: dec(li.gstRate),
      cgst: dec(li.cgst),
      sgst: dec(li.sgst),
      igst: dec(li.igst),
      lineTotal: dec(li.lineTotal),
    })),
  };
}

class QuotationRepository {
  async findAll(f: QuotationFilters): Promise<PaginatedQuotations> {
    const skip = (f.page - 1) * f.limit;
    const where: Prisma.QuotationWhereInput = {
      isDeleted: false,
      ...(f.status ? { status: f.status } : {}),
      ...(f.customerId ? { customerId: f.customerId } : {}),
      ...(f.createdByUserId ? { createdByUserId: f.createdByUserId } : {}),
      ...(f.createdByTechId ? { createdByTechId: f.createdByTechId } : {}),
      ...(f.branchId ? { branchId: f.branchId } : {}),
      ...(f.dateFrom || f.dateTo
        ? {
            issueDate: {
              ...(f.dateFrom ? { gte: f.dateFrom } : {}),
              ...(f.dateTo ? { lte: f.dateTo } : {}),
            },
          }
        : {}),
    };

    const searchFilter = buildQuotationSearchFilter(f.search);
    if (searchFilter) where.OR = searchFilter;

    const [rows, total] = await Promise.all([
      prisma.quotation.findMany({
        where,
        include: quotationListInclude,
        orderBy: { createdAt: "desc" },
        skip,
        take: f.limit,
      }),
      prisma.quotation.count({ where }),
    ]);

    return {
      data: rows.map(mapQuotation),
      total,
      page: f.page,
      limit: f.limit,
      totalPages: Math.ceil(total / f.limit) || 1,
    };
  }

  async findById(id: string, withRelations = true): Promise<IQuotation | null> {
    const row = await prisma.quotation.findFirst({
      where: { id, isDeleted: false },
      include: withRelations ? quotationInclude : undefined,
    });
    return row ? mapQuotation(row) : null;
  }

  async findProductSourcingNotes(
    scope: ProductSourcingNoteScope,
  ): Promise<ProductSourcingNoteReference[]> {
    const rows = await prisma.quotationLineItem.findMany({
      where: buildProductSourcingNoteWhere(scope),
      select: {
        internalNote: true,
        purchasePrice: true,
        updatedAt: true,
        quotation: {
          select: {
            quoteNo: true,
            issueDate: true,
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 50,
    });

    return mapProductSourcingNoteRows(rows, 10);
  }

  async softDelete(id: string): Promise<void> {
    await prisma.quotation.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });
  }

  async softDeleteMany(ids: string[]): Promise<number> {
    const result = await prisma.quotation.updateMany({
      where: { id: { in: ids }, isDeleted: false },
      data: { isDeleted: true, deletedAt: new Date() },
    });
    return result.count;
  }
}

export default new QuotationRepository();
export { quotationInclude, quotationListInclude, mapQuotation };
