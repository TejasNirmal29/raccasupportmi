import { prisma } from "@/lib/prisma.mts";
import { Prisma, WarrantyStatus } from "@prisma/client.ts";
import type {
  IWarranty,
  WarrantyFilters,
  PaginatedWarranties,
  CreateWarrantyData,
  UpdateWarrantyData,
  WarrantyLookupResult,
} from "./interface.mts";

export const warrantySelect = {
  id: true,
  warrantyNo: true,
  status: true,
  customerId: true,
  customer: {
    select: {
      id: true,
      customerId: true,
      companyName: true,
      homeBranchId: true,
    },
  },
  productCategoryId: true,
  productCategory: { select: { id: true, name: true } },
  serialNumber: true,
  description: true,
  startDate: true,
  periodYears: true,
  periodMonths: true,
  expiresAt: true,
  invoiceUrl: true,
  createdByUserId: true,
  createdByTechId: true,
  createdByActorName: true,
  createdByActorType: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.WarrantySelect;

class WarrantyRepository {
  async findAll(
    f: WarrantyFilters & { fromDate?: Date; toDate?: Date },
  ): Promise<PaginatedWarranties> {
    const skip = (f.page - 1) * f.limit;
    const whereParts: Prisma.WarrantyWhereInput[] = [];

    if (f.customerId) whereParts.push({ customerId: f.customerId });
    if (f.productCategoryId)
      whereParts.push({ productCategoryId: f.productCategoryId });
    if (f.status) whereParts.push({ status: f.status });

    if (
      f.homeBranchFilter &&
      "homeBranchId" in f.homeBranchFilter
    ) {
      whereParts.push({
        customer: { homeBranchId: f.homeBranchFilter.homeBranchId },
      });
    }

    if (f.fromDate || f.toDate) {
      whereParts.push({
        createdAt: {
          ...(f.fromDate && { gte: f.fromDate }),
          ...(f.toDate && { lte: f.toDate }),
        },
      });
    }

    if (f.search) {
      whereParts.push({
        OR: [
          { warrantyNo: { contains: f.search, mode: "insensitive" } },
          { serialNumber: { contains: f.search, mode: "insensitive" } },
          {
            customer: {
              companyName: { contains: f.search, mode: "insensitive" },
            },
          },
        ],
      });
    }

    const where: Prisma.WarrantyWhereInput = whereParts.length
      ? { AND: whereParts }
      : {};
    const [data, total] = await prisma.$transaction([
      prisma.warranty.findMany({
        where,
        select: warrantySelect,
        skip,
        take: f.limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.warranty.count({ where }),
    ]);
    return {
      data: data as IWarranty[],
      meta: {
        total,
        page: f.page,
        limit: f.limit,
        totalPages: Math.ceil(total / f.limit),
      },
    };
  }

  async findById(id: string): Promise<IWarranty | null> {
    return prisma.warranty.findUnique({
      where: { id },
      select: warrantySelect,
    }) as Promise<IWarranty | null>;
  }

  async lookupBySerial(
    serialNumber: string,
    customerId: string,
  ): Promise<WarrantyLookupResult | null> {
    const w = await prisma.warranty.findUnique({
      where: { customerId_serialNumber: { customerId, serialNumber } },
      select: {
        id: true,
        warrantyNo: true,
        status: true,
        expiresAt: true,
        serialNumber: true,
        productCategory: { select: { id: true, name: true } },
      },
    });
    return w
      ? {
          warrantyId: w.id,
          warrantyNo: w.warrantyNo,
          status: w.status,
          expiresAt: w.expiresAt,
          serialNumber: w.serialNumber,
          productCategory: w.productCategory,
        }
      : null;
  }

  async existsBySerialAndCustomer(
    serialNumber: string,
    customerId: string,
    excludeId?: string,
  ): Promise<boolean> {
    return (
      (await prisma.warranty.count({
        where: {
          serialNumber,
          customerId,
          ...(excludeId && { NOT: { id: excludeId } }),
        },
      })) > 0
    );
  }

  async create(data: CreateWarrantyData): Promise<IWarranty> {
    return prisma.warranty.create({
      data,
      select: warrantySelect,
    }) as Promise<IWarranty>;
  }

  async update(id: string, data: UpdateWarrantyData): Promise<IWarranty> {
    return prisma.warranty.update({
      where: { id },
      data,
      select: warrantySelect,
    }) as Promise<IWarranty>;
  }

  async hardDelete(id: string): Promise<void> {
    await prisma.warranty.delete({ where: { id } });
  }

  async markExpiredBatch(): Promise<number> {
    const { count } = await prisma.warranty.updateMany({
      where: { status: WarrantyStatus.ACTIVE, expiresAt: { lt: new Date() } },
      data: { status: WarrantyStatus.EXPIRED },
    });
    return count;
  }
  async countLinkedTickets(warrantyId: string): Promise<number> {
    return prisma.ticket.count({ where: { warrantyId } });
  }
  async findLinkedTickets(
    warrantyId: string,
    page: number,
    limit: number,
  ): Promise<{
    data: any[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const skip = (page - 1) * limit;
    const where = { warrantyId };
    const [data, total] = await prisma.$transaction([
      prisma.ticket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          ticketNo: true,
          status: true,
          priority: true,
          source: true,
          issueBrief: true,
          description: true,
          serviceLocation: true,
          serialNumber: true,
          warrantyLinkStatus: true,
          otherProduct: true,
          otherJobType: true,
          secondaryPhone: true,
          callOutcome: true,
          workNotes: true,
          proofPhotoUrls: true,
          createdAt: true,
          updatedAt: true,
          closedAt: true,
          // ── Relations ──────────────────────────────────────────
          customer: {
            select: {
              id: true,
              companyName: true,
              pocName: true,
              pocPhone: true,
              pocEmail: true,
            },
          },
          productCategory: { select: { id: true, name: true } },
          issueType: { select: { id: true, name: true } },
          jobType: { select: { id: true, name: true, isOther: true } },
          technician: {
            select: { id: true, techId: true, fullName: true },
          },
          createdByUser: { select: { id: true, name: true } },
          createdByTech: { select: { id: true, techId: true, fullName: true } },
        },
      }),
      prisma.ticket.count({ where }),
    ]);
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}

export default new WarrantyRepository();
