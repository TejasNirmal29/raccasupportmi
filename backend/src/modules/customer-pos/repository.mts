// src/modules/customer-pos/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { Prisma } from "@prisma/client.ts";
import type {
  CustomerPoFilters,
  ICustomerPurchaseOrder,
  PaginatedCustomerPos,
} from "./interface.mts";

const customerPoInclude = {
  customer: {
    select: {
      id: true,
      companyName: true,
      pocName: true,
      pocPhone: true,
      secondaryPocName: true,
      secondaryPocPhone: true,
      address: true,
      city: true,
      gstNumber: true,
    },
  },
  branch: { select: { id: true, name: true, code: true } },
  quotation: {
    select: {
      id: true,
      quoteNo: true,
      grandTotal: true,
    },
  },
  lines: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          sku: true,
          hsnSac: true,
          unit: true,
          requireSerialNumbers: true,
          isActive: true,
          deletedAt: true,
        },
      },
    },
  },
} satisfies Prisma.CustomerPurchaseOrderInclude;

type Row = Prisma.CustomerPurchaseOrderGetPayload<{
  include: typeof customerPoInclude;
}>;

export function mapCustomerPo(row: Row): ICustomerPurchaseOrder {
  return {
    id: row.id,
    poNumber: row.poNumber,
    customerId: row.customerId,
    branchId: row.branchId,
    quotationId: row.quotationId,
    receivedDate: row.receivedDate,
    status: row.status,
    filePath: row.filePath,
    fileName: row.fileName,
    notes: row.notes,
    createdByUserId: row.createdByUserId,
    createdByTechId: row.createdByTechId,
    isDeleted: row.isDeleted,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    customer: row.customer,
    branch: row.branch,
    quotation: row.quotation
      ? {
          id: row.quotation.id,
          quoteNo: row.quotation.quoteNo,
          grandTotal: Number(row.quotation.grandTotal ?? 0),
        }
      : null,
    lines: row.lines?.map((l) => ({
      id: l.id,
      customerPoId: l.customerPoId,
      sortOrder: l.sortOrder,
      productId: l.productId,
      description: l.description,
      sku: l.sku,
      uom: l.uom,
      hsnSac: l.hsnSac,
      orderedQty: Number(l.orderedQty),
      product: l.product,
    })),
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

class CustomerPoRepository {
  async findAll(filters: CustomerPoFilters): Promise<PaginatedCustomerPos> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const where: Prisma.CustomerPurchaseOrderWhereInput = {
      isDeleted: false,
      ...(filters.status && { status: filters.status }),
      ...(filters.customerId && { customerId: filters.customerId }),
      ...(filters.branchId && {
        branchId:
          typeof filters.branchId === "string"
            ? filters.branchId
            : { in: filters.branchId.in },
      }),
      ...(filters.search && {
        OR: [
          { poNumber: { contains: filters.search, mode: "insensitive" } },
          { notes: { contains: filters.search, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.customerPurchaseOrder.findMany({
        where,
        skip,
        take,
        orderBy: { receivedDate: "desc" },
        include: customerPoInclude,
      }),
      prisma.customerPurchaseOrder.count({ where }),
    ]);

    return {
      data: rows.map(mapCustomerPo),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(id: string): Promise<ICustomerPurchaseOrder | null> {
    const row = await prisma.customerPurchaseOrder.findFirst({
      where: { id, isDeleted: false },
      include: customerPoInclude,
    });
    return row ? mapCustomerPo(row) : null;
  }
}

export { customerPoInclude };
export default new CustomerPoRepository();
