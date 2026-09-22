// src/modules/customer/repository.mts
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import {
  isCustomerCodeQuery,
  isDigitQuery,
  isGstLikeQuery,
} from "@/lib/search-shape.mts";
import { generatePublicSlug } from "./public-slug.mts";
import type {
  ICustomerRepository,
  ICustomer,
  CustomerOption,
  CreateCustomerData,
  UpdateCustomerData,
  CustomerFilters,
  PaginatedCustomers,
  ICustomerSearchResult,
  PublicCustomerStatusRow,
} from "./interface.mts";

// ─── Shared select ────────────────────────────────────────────────────────────
const customerSelect = {
  id: true,
  customerId: true,
  companyName: true,
  pocName: true,
  pocPhone: true,
  secondaryPocPhone: true,
  pocEmail: true,
  secondaryPocEmail: true,
  city: true,
  address: true,
  gmapLink: true,
  gstNumber: true,
  gstImageUrl: true,
  isActive: true,
  portalEnabled: true,
  publicSlug: true,
  categoryId: true,
  customerTypeId: true,
  homeBranchId: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true } },
  customerType: {
    select: { id: true, name: true, allowsProductCategory: true },
  },
  productCategories: { select: { id: true, name: true } },
  _count: { select: { tickets: true } },
} satisfies Prisma.CustomerSelect;

type CustomerRow = Prisma.CustomerGetPayload<{ select: typeof customerSelect }>;

function customerSearchOr(q: string): Prisma.CustomerWhereInput["OR"] {
  const digits = q.replace(/[\s+()-]/g, "");
  if (isDigitQuery(q)) {
    return [
      { pocPhone: { contains: digits } },
      { secondaryPocPhone: { contains: digits } },
      { customerId: { contains: q, mode: "insensitive" } },
    ];
  }
  if (isGstLikeQuery(q)) {
    return [{ gstNumber: { contains: q, mode: "insensitive" } }];
  }
  if (isCustomerCodeQuery(q)) {
    return [{ customerId: { contains: q, mode: "insensitive" } }];
  }
  return [
    { companyName: { contains: q, mode: "insensitive" } },
    { pocName: { contains: q, mode: "insensitive" } },
    { pocEmail: { contains: q, mode: "insensitive" } },
    { gstNumber: { contains: q, mode: "insensitive" } },
    { customerId: { contains: q, mode: "insensitive" } },
    { city: { contains: q, mode: "insensitive" } },
  ];
}

const customerSearchSelect = {
  id: true,
  customerId: true,
  companyName: true,
  pocName: true,
  pocPhone: true,
  secondaryPocPhone: true,
  pocEmail: true,
  secondaryPocEmail: true,
  city: true,
  address: true,
  gstNumber: true,
  category: { select: { id: true, name: true } },
  customerType: { select: { id: true, name: true } },
} satisfies Prisma.CustomerSelect;

function mapCustomer(raw: CustomerRow): ICustomer {
  const { _count, ...rest } = raw;
  return { ...rest, totalTickets: _count.tickets };
}

// ─── Where builder ────────────────────────────────────────────────────────────
function buildWhere(filters: CustomerFilters): Prisma.CustomerWhereInput {
  return {
    ...(filters.isActive !== undefined && { isActive: filters.isActive }),
    ...(filters.city && {
      city: { contains: filters.city, mode: "insensitive" },
    }),
    ...(filters.categoryId && { categoryId: filters.categoryId }),
    ...(filters.customerTypeId && { customerTypeId: filters.customerTypeId }),
    // ADD these three:
    ...(filters.pocPhone && { pocPhone: { contains: filters.pocPhone } }),
    ...(filters.pocEmail && {
      pocEmail: { contains: filters.pocEmail, mode: "insensitive" },
    }),
    ...(filters.gstNumber && {
      gstNumber: { contains: filters.gstNumber, mode: "insensitive" },
    }),
    ...(filters.homeBranchId && { homeBranchId: filters.homeBranchId }),
    ...(filters.homeBranchIds && { homeBranchId: { in: filters.homeBranchIds } }),
    ...(filters.search && {
      OR: customerSearchOr(filters.search),
    }),
  };
}

// ─── Repository ───────────────────────────────────────────────────────────────
class CustomerRepository implements ICustomerRepository {
  // ─── Search ───────────────────────────────────────────────────────────────
  async searchCustomers(
    q: string,
    limit: number,
  ): Promise<ICustomerSearchResult[]> {
    const initials = q.replace(/\s+/g, "").toLowerCase();
    const isInitials =
      /^[a-z]{1,6}$/i.test(initials) &&
      q.split(/\s+/).every((w) => w.length <= 2);

    const rows = await prisma.customer.findMany({
      where: {
        isActive: true,
        OR: customerSearchOr(q),
      },
      select: customerSearchSelect,
      orderBy: { companyName: "asc" },
      take: isInitials ? limit * 4 : limit,
    });

    if (!isInitials) {
      return rows.map((c) => ({ ...c, productCategories: [] }));
    }

    const out: ICustomerSearchResult[] = [];
    for (const c of rows) {
      const ci = c.companyName
        .split(/\s+/)
        .map((w) => w[0]?.toLowerCase() ?? "")
        .join("");
      if (ci.startsWith(initials)) {
        out.push({ ...c, productCategories: [] });
        if (out.length === limit) break;
      }
    }
    return out;
  }

  // Lightweight search for technicians: only return id + companyName
  async searchCustomersLite(
    q: string,
    limit: number,
  ): Promise<{ id: string; companyName: string }[]> {
    const rows = await prisma.customer.findMany({
      where: {
        isActive: true,
        OR: customerSearchOr(q),
      },
      select: { id: true, companyName: true },
      orderBy: { companyName: "asc" },
      take: limit,
    });
    return rows;
  }

  // ─── List ─────────────────────────────────────────────────────────────────
  async findAll(filters: CustomerFilters): Promise<PaginatedCustomers> {
    const page = Math.max(filters.page, 1);
    const limit = Math.max(filters.limit, 1);
    const skip = (page - 1) * limit;
    const where = buildWhere(filters);

    const [data, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        select: customerSelect,
        orderBy: { companyName: "asc" },
        skip,
        take: limit,
      }),
      prisma.customer.count({ where }),
    ]);

    return {
      data: data.map(mapCustomer),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOptions(filters: Pick<CustomerFilters, "homeBranchIds"> = {}): Promise<CustomerOption[]> {
    return prisma.customer.findMany({
      where: {
        isActive: true,
        ...(filters.homeBranchIds ? { homeBranchId: { in: filters.homeBranchIds } } : {}),
      },
      select: {
        id: true,
        customerId: true,
        companyName: true,
        pocName: true,
        pocPhone: true,
        city: true,
        category: { select: { id: true, name: true } },
        customerType: { select: { id: true, name: true } },
        productCategories: { select: { id: true, name: true } },
      },
      orderBy: { companyName: "asc" },
    });
  }

  async findById(id: string): Promise<ICustomer | null> {
    const raw = await prisma.customer.findUnique({
      where: { id },
      select: customerSelect,
    });
    return raw ? mapCustomer(raw) : null;
  }

  // ─── Write ────────────────────────────────────────────────────────────────
  async create(data: CreateCustomerData): Promise<ICustomer> {
    const raw = await prisma.customer.create({
      data: {
        customerId: data.customerId,
        companyName: data.companyName,
        pocName: data.pocName,
        pocPhone: data.pocPhone ?? null,
        secondaryPocPhone: data.secondaryPocPhone ?? null,
        pocEmail: data.pocEmail,
        secondaryPocEmail: data.secondaryPocEmail ?? null,
        city: data.city,
        address: data.address,
        gmapLink: data.gmapLink,
        gstNumber: data.gstNumber,
        gstImageUrl: data.gstImageUrl,
        publicSlug: data.publicSlug ?? generatePublicSlug(),

        isActive: data.isActive ?? true,
        category: { connect: { id: data.categoryId } },
        customerType: { connect: { id: data.customerTypeId } },
        ...(data.homeBranchId
          ? { homeBranch: { connect: { id: data.homeBranchId } } }
          : {}),
        // Only connect product categories when the caller supplies IDs.
        // Service layer guarantees this array is empty/absent when
        // CustomerType.allowsProductCategory = false.
        ...(data.productCategoryIds?.length
          ? {
              productCategories: {
                connect: data.productCategoryIds.map((id) => ({ id })),
              },
            }
          : {}),
      },
      select: customerSelect,
    });
    return mapCustomer(raw);
  }

  async update(id: string, data: UpdateCustomerData): Promise<ICustomer> {
    // Destructure M2M IDs out — they need special Prisma syntax
    const {
      productCategoryIds,
      customerTypeId,
      categoryId,
      homeBranchId,
      ...scalarData
    } = data;

    const raw = await prisma.customer.update({
      where: { id },
      data: {
        ...scalarData,
        ...(categoryId ? { category: { connect: { id: categoryId } } } : {}),
        ...(customerTypeId
          ? { customerType: { connect: { id: customerTypeId } } }
          : {}),
        ...(homeBranchId !== undefined
          ? homeBranchId
            ? { homeBranch: { connect: { id: homeBranchId } } }
            : { homeBranch: { disconnect: true } }
          : {}),
        // productCategoryIds = undefined → leave M2M untouched
        // productCategoryIds = []        → clear all (service sends [] when type flips to no-allow)
        // productCategoryIds = [...]     → replace full set
        ...(productCategoryIds !== undefined
          ? {
              productCategories: {
                set: productCategoryIds.map((pcId) => ({ id: pcId })),
              },
            }
          : {}),
      },
      select: customerSelect,
    });
    return mapCustomer(raw);
  }

  async hardDelete(id: string): Promise<void> {
    await prisma.customer.delete({ where: { id } });
  }

  // ─── Public status link ────────────────────────────────────────────────────
  async findByPublicSlug(slug: string): Promise<PublicCustomerStatusRow | null> {
    const raw = await prisma.customer.findFirst({
      where: { publicSlug: slug, isActive: true },
      select: {
        id: true,
        companyName: true,
        portalEnabled: true,
        _count: {
          select: {
            tickets: { where: { status: { not: "DONE" } } },
          },
        },
        tickets: {
          where: { status: { not: "DONE" } },
          select: {
            ticketNo: true,
            status: true,
            productCategory: { select: { name: true } },
            createdAt: true,
            closedAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });

    if (!raw) return null;

    return {
      id: raw.id,
      companyName: raw.companyName,
      portalEnabled: raw.portalEnabled,
      ticketsCount: raw._count.tickets,
      productCategories: [],
      tickets: raw.tickets.map((t) => ({
        ticketNo: t.ticketNo,
        status: t.status,
        productCategoryName: t.productCategory?.name ?? null,
        createdAt: t.createdAt,
        closedAt: t.closedAt,
      })),
    };
  }

  async rotatePublicSlug(id: string, slug: string): Promise<void> {
    await prisma.customer.update({
      where: { id },
      data: { publicSlug: slug },
      select: { id: true },
    });
  }
}

export default new CustomerRepository();
