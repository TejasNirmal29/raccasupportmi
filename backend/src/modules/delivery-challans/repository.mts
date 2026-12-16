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
  secondaryPocName: true,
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
  podDocuments: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, fileName: true, createdAt: true },
  },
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
  const { podFilePath: _podFilePath, selfCompanyName: _selfCompanyName, ...publicRow } = row;
  return {
    ...publicRow,
    podFilePath: null,
    selfCompanyName: null,
    totalAmount: dec(row.totalAmount),
    podDocuments: (row.podDocuments ?? []).map((doc: any) => ({
      id: doc.id,
      name: doc.fileName,
      createdAt: doc.createdAt,
    })),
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

    const andFilters: Prisma.DeliveryChallanWhereInput[] = [];
    if (f.status === "CLOSED") {
      andFilters.push({ status: "DISPATCHED", podStatus: "RECEIVED" });
    } else if (f.status === "DISPATCHED") {
      andFilters.push({ status: "DISPATCHED", OR: [{ podStatus: "PENDING" }, { podStatus: null }] });
    } else if (f.status) {
      andFilters.push({ status: f.status });
    }
    if (f.podReminder) {
      andFilters.push({ status: "DISPATCHED", podStatus: "PENDING", podDueDate: { lte: new Date() } });
    }
    if (q) {
      andFilters.push({
        OR: [
          { dcNo: { contains: q, mode: "insensitive" } },
          { customerPoNumber: { contains: q, mode: "insensitive" } },
          { transportMode: { contains: q, mode: "insensitive" } },
          { customer: { companyName: { contains: q, mode: "insensitive" } } },
          { lineItems: { some: { OR: [
            { description: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
            { serials: { some: { serialNumber: { contains: q, mode: "insensitive" } } } },
          ] } } },
        ],
      });
    }

    const where: Prisma.DeliveryChallanWhereInput = {
      isDeleted: false,
      ...(f.customerId && { customerId: f.customerId }),
      ...(f.branchId !== undefined && { branchId: f.branchId }),
      ...(andFilters.length ? { AND: andFilters } : {}),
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
    branchId: string,
    excludeId?: string,
  ): Promise<{ id: string } | null> {
    return prisma.deliveryChallan.findFirst({
      where: {
        branchId,
        isDeleted: false,
        dcNo: { equals: dcNo.trim(), mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
  }
}

export default new DeliveryChallanRepository();
