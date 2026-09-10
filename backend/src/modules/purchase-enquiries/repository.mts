// src/modules/purchase-enquiries/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { Prisma, PurchaseEnquiryStatus } from "@prisma/client.ts";
import type {
  IPurchaseEnquiry,
  IPurchaseEnquiryLineItem,
  PaginatedPurchaseEnquiries,
  PurchaseEnquiryFilters,
} from "./interface.mts";

export const purchaseEnquiryInclude = {
  lineItems: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: { select: { id: true, name: true, sku: true } },
    },
  },
  branch: { select: { id: true, name: true, code: true } },
  vendor: { select: { id: true, name: true, code: true } },
  convertedPurchaseOrder: { select: { id: true, poNo: true } },
} satisfies Prisma.PurchaseEnquiryInclude;

type EnquiryRow = Prisma.PurchaseEnquiryGetPayload<{
  include: typeof purchaseEnquiryInclude;
}>;

function toNum(v: unknown): number {
  return Number(v ?? 0);
}

function mapLine(
  row: EnquiryRow["lineItems"][number],
): IPurchaseEnquiryLineItem {
  return {
    id: row.id,
    enquiryId: row.enquiryId,
    sortOrder: row.sortOrder,
    description: row.description,
    sku: row.sku,
    hsnSac: row.hsnSac,
    uom: row.uom,
    quantity: toNum(row.quantity),
    notes: row.notes,
    productId: row.productId,
    product: row.product ?? null,
  };
}

export function mapPurchaseEnquiry(row: EnquiryRow): IPurchaseEnquiry {
  return {
    id: row.id,
    enqNo: row.enqNo,
    branchId: row.branchId,
    vendorId: row.vendorId,
    status: row.status,
    subject: row.subject,
    notes: row.notes,
    issueDate: row.issueDate,
    validUntil: row.validUntil,
    convertedPurchaseOrderId: row.convertedPurchaseOrderId,
    sourceQuotationId: row.sourceQuotationId,
    createdByUserId: row.createdByUserId,
    createdByTechId: row.createdByTechId,
    isDeleted: row.isDeleted,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lineItems: row.lineItems.map(mapLine),
    branch: row.branch,
    vendor: row.vendor,
    convertedPurchaseOrder: row.convertedPurchaseOrder,
  };
}

function paginate(page = 1, limit = 25) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  return {
    skip: (safePage - 1) * safeLimit,
    take: safeLimit,
    page: safePage,
    limit: safeLimit,
  };
}

class PurchaseEnquiryRepository {
  async findAll(
    filters: PurchaseEnquiryFilters,
  ): Promise<PaginatedPurchaseEnquiries> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const where: Prisma.PurchaseEnquiryWhereInput = {
      isDeleted: false,
      ...(filters.status && { status: filters.status }),
      ...(filters.vendorId && { vendorId: filters.vendorId }),
      ...(filters.branchId && {
        branchId:
          typeof filters.branchId === "string"
            ? filters.branchId
            : { in: filters.branchId.in },
      }),
      ...(filters.search && {
        OR: [
          { enqNo: { contains: filters.search, mode: "insensitive" } },
          { subject: { contains: filters.search, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.purchaseEnquiry.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: purchaseEnquiryInclude,
      }),
      prisma.purchaseEnquiry.count({ where }),
    ]);

    return {
      data: rows.map(mapPurchaseEnquiry),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(id: string): Promise<IPurchaseEnquiry | null> {
    const row = await prisma.purchaseEnquiry.findFirst({
      where: { id, isDeleted: false },
      include: purchaseEnquiryInclude,
    });
    return row ? mapPurchaseEnquiry(row) : null;
  }

  async updateStatus(
    id: string,
    status: PurchaseEnquiryStatus,
  ): Promise<IPurchaseEnquiry> {
    const row = await prisma.purchaseEnquiry.update({
      where: { id },
      data: { status },
      include: purchaseEnquiryInclude,
    });
    return mapPurchaseEnquiry(row);
  }
}

export default new PurchaseEnquiryRepository();
