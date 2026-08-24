import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  DeliveryChallanFilters,
  IDeliveryChallan,
  PaginatedDeliveryChallans,
} from "./interface.mts";

function dec(v: Prisma.Decimal | number | null | undefined): number | null {
  if (v == null) return null;
  return typeof v === "number" ? v : Number(v);
}

const customerSelect = {
  id: true,
  customerId: true,
  companyName: true,
  pocName: true,
  pocPhone: true,
  secondaryPocPhone: true,
  pocEmail: true,
  city: true,
  address: true,
  gstNumber: true,
} satisfies Prisma.CustomerSelect;

const branchSelect = {
  id: true,
  name: true,
  code: true,
} satisfies Prisma.BranchSelect;

export const deliveryChallanInclude = {
  customer: { select: customerSelect },
  branch: { select: branchSelect },
  lineItems: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: { select: { id: true, name: true, sku: true } },
      serials: true,
    },
  },
} satisfies Prisma.DeliveryChallanInclude;

const deliveryChallanListInclude = {
  customer: { select: customerSelect },
  branch: { select: branchSelect },
} satisfies Prisma.DeliveryChallanInclude;

export function mapDeliveryChallan(row: any): IDeliveryChallan {
  return {
    ...row,
    totalAmount: dec(row.totalAmount),
    lineItems: (row.lineItems ?? []).map((li: any) => ({
      ...li,
      quantity: dec(li.quantity) ?? 0,
      unitPrice: dec(li.unitPrice),
      serials: li.serials ?? [],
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

class DeliveryChallanRepository {
  async findAll(f: DeliveryChallanFilters): Promise<PaginatedDeliveryChallans> {
    const { skip, take, page, limit } = paginate(f.page, f.limit);
    const q = f.search?.trim();

    const where: Prisma.DeliveryChallanWhereInput = {
      isDeleted: false,
      ...(f.status && { status: f.status }),
      ...(f.customerId && { customerId: f.customerId }),
      ...(f.branchId !== undefined && { branchId: f.branchId }),
      ...(q && {
        OR: [
          { dcNo: { contains: q, mode: "insensitive" } },
          { customerPoNumber: { contains: q, mode: "insensitive" } },
          { transportMode: { contains: q, mode: "insensitive" } },
          {
            customer: {
              companyName: { contains: q, mode: "insensitive" },
            },
          },
          {
            lineItems: {
              some: {
                OR: [
                  { description: { contains: q, mode: "insensitive" } },
                  { sku: { contains: q, mode: "insensitive" } },
                  {
                    serials: {
                      some: {
                        serialNumber: { contains: q, mode: "insensitive" },
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.deliveryChallan.findMany({
        where,
        include: deliveryChallanListInclude,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.deliveryChallan.count({ where }),
    ]);

    return {
      data: rows.map(mapDeliveryChallan),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(id: string): Promise<IDeliveryChallan | null> {
    const row = await prisma.deliveryChallan.findFirst({
      where: { id, isDeleted: false },
      include: deliveryChallanInclude,
    });
    return row ? mapDeliveryChallan(row) : null;
  }

  async findByDcNo(
    dcNo: string,
    excludeId?: string,
  ): Promise<{ id: string } | null> {
    // Include soft-deleted rows — dcNo is globally unique in the DB.
    return prisma.deliveryChallan.findFirst({
      where: {
        dcNo: { equals: dcNo.trim(), mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
  }
}

export default new DeliveryChallanRepository();
