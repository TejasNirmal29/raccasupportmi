// src/modules/purchase-orders/repository.mts

import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  IPurchaseOrder,
  IVendor,
  PaginatedPurchaseOrders,
  PaginatedVendors,
  PurchaseOrderFilters,
  VendorFilters,
} from "./interface.mts";

function dec(v: Prisma.Decimal | number | null | undefined): number {
  if (v == null) return 0;
  return typeof v === "number" ? v : Number(v);
}

const poVendorSelect = {
  id: true,
  name: true,
  code: true,
  contactName: true,
  phone: true,
  secondaryPhone: true,
  email: true,
  secondaryEmail: true,
  gstNumber: true,
  address: true,
  city: true,
  state: true,
  pincode: true,
} satisfies Prisma.VendorSelect;
const poVendorListSelect = {
  id: true,
  name: true,
  code: true,
} satisfies Prisma.VendorSelect;
const poBranchSelect = {
  id: true,
  name: true,
  code: true,
  address: true,
  city: true,
  state: true,
  pincode: true,
  gstin: true,
} satisfies Prisma.BranchSelect;
const poBranchListSelect = { id: true, name: true, code: true } satisfies Prisma.BranchSelect;

/** Full graph for detail, mutations, and PDF. */
export const purchaseOrderInclude = {
  vendor: { select: poVendorSelect },
  branch: { select: poBranchSelect },
  sourceQuotation: { select: { id: true, quoteNo: true, status: true } },
  lineItems: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      product: { select: { id: true, name: true, sku: true } },
    },
  },
} satisfies Prisma.PurchaseOrderInclude;

/** Slim include for list endpoints. */
const purchaseOrderListInclude = {
  vendor: { select: poVendorListSelect },
  branch: { select: poBranchListSelect },
  sourceQuotation: { select: { id: true, quoteNo: true } },
} satisfies Prisma.PurchaseOrderInclude;

export function mapPurchaseOrder(row: any): IPurchaseOrder {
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

function mapVendor(row: any): IVendor {
  return { ...row };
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

class PurchaseOrderRepository {
  async findAll(f: PurchaseOrderFilters): Promise<PaginatedPurchaseOrders> {
    const { skip, take, page, limit } = paginate(f.page, f.limit);

    const where: Prisma.PurchaseOrderWhereInput = {
      isDeleted: false,
      ...(f.status && { status: f.status }),
      ...(f.vendorId && { vendorId: f.vendorId }),
      ...(f.branchId !== undefined && { branchId: f.branchId }),
      ...(f.search?.trim() && {
        OR: [
          { poNo: { contains: f.search.trim(), mode: "insensitive" } },
          { vendor: { name: { contains: f.search.trim(), mode: "insensitive" } } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where,
        include: purchaseOrderListInclude,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.purchaseOrder.count({ where }),
    ]);

    return {
      data: rows.map(mapPurchaseOrder),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findById(id: string): Promise<IPurchaseOrder | null> {
    const row = await prisma.purchaseOrder.findFirst({
      where: { id, isDeleted: false },
      include: purchaseOrderInclude,
    });
    return row ? mapPurchaseOrder(row) : null;
  }

  async findBySourceQuotationId(quotationId: string): Promise<{ id: string; poNo: string } | null> {
    return prisma.purchaseOrder.findFirst({
      where: { sourceQuotationId: quotationId, isDeleted: false },
      select: { id: true, poNo: true },
    });
  }
}

class VendorRepository {
  async findAll(f: VendorFilters): Promise<PaginatedVendors> {
    const { skip, take, page, limit } = paginate(f.page, f.limit);
    const q = f.search?.trim();

    let serviceBrandIds: string[] = [];
    if (q) {
      const pattern = `%${q}%`;
      const matched = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM vendors
        WHERE "deletedAt" IS NULL
          AND (
            EXISTS (SELECT 1 FROM unnest(services) AS s WHERE s ILIKE ${pattern})
            OR EXISTS (SELECT 1 FROM unnest(brands) AS b WHERE b ILIKE ${pattern})
          )
      `;
      serviceBrandIds = matched.map((row) => row.id);
    }

    const where: Prisma.VendorWhereInput = {
      deletedAt: null,
      ...(f.isActive !== undefined && { isActive: f.isActive }),
      ...(q && {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { code: { contains: q, mode: "insensitive" } },
          { contactName: { contains: q, mode: "insensitive" } },
          { phone: { contains: q, mode: "insensitive" } },
          { secondaryPhone: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { secondaryEmail: { contains: q, mode: "insensitive" } },
          { gstNumber: { contains: q, mode: "insensitive" } },
          ...(serviceBrandIds.length
            ? [{ id: { in: serviceBrandIds } }]
            : []),
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
      }),
      prisma.vendor.count({ where }),
    ]);

    return {
      data: rows.map(mapVendor),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findById(id: string): Promise<IVendor | null> {
    const row = await prisma.vendor.findFirst({ where: { id, deletedAt: null } });
    return row ? mapVendor(row) : null;
  }

  async findByCode(code: string, excludeId?: string): Promise<IVendor | null> {
    const row = await prisma.vendor.findFirst({
      where: {
        code: { equals: code, mode: "insensitive" },
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    return row ? mapVendor(row) : null;
  }

  async create(data: {
    name: string;
    code?: string | null;
    contactName?: string | null;
    phone?: string | null;
    secondaryPhone?: string | null;
    email?: string | null;
    secondaryEmail?: string | null;
    gstNumber?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    services: string[];
    brands: string[];
  }): Promise<IVendor> {
    const row = await prisma.vendor.create({
      data: {
        name: data.name,
        code: data.code ?? null,
        contactName: data.contactName ?? null,
        phone: data.phone ?? null,
        secondaryPhone: data.secondaryPhone ?? null,
        email: data.email ?? null,
        secondaryEmail: data.secondaryEmail ?? null,
        gstNumber: data.gstNumber ?? null,
        address: data.address ?? null,
        city: data.city ?? null,
        state: data.state ?? null,
        pincode: data.pincode ?? null,
        services: data.services,
        brands: data.brands,
      },
    });
    return mapVendor(row);
  }

  async update(
    id: string,
    data: Partial<{
      name: string;
      code: string | null;
      contactName: string | null;
      phone: string | null;
      secondaryPhone: string | null;
      email: string | null;
      secondaryEmail: string | null;
      gstNumber: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      pincode: string | null;
      services: string[];
      brands: string[];
      isActive: boolean;
    }>,
  ): Promise<IVendor> {
    const row = await prisma.vendor.update({ where: { id }, data });
    return mapVendor(row);
  }

  async softDelete(id: string): Promise<IVendor> {
    const row = await prisma.vendor.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return mapVendor(row);
  }
}

export default new PurchaseOrderRepository();
export const vendorRepository = new VendorRepository();
