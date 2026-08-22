// src/modules/customer/repository.mts
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  ICustomerRepository,
  ICustomer,
  CustomerOption,
  CreateCustomerData,
  UpdateCustomerData,
  CustomerFilters,
  PaginatedCustomers,
  ICustomerSearchResult,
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
    ...(filters.homeBranchFilter &&
    "homeBranchId" in filters.homeBranchFilter
      ? { homeBranchId: filters.homeBranchFilter.homeBranchId }
      : {}),
    ...(filters.search && {
      OR: [
        { companyName: { contains: filters.search, mode: "insensitive" } },
        { pocName: { contains: filters.search, mode: "insensitive" } },
        { city: { contains: filters.search, mode: "insensitive" } },
        { pocEmail: { contains: filters.search, mode: "insensitive" } },
        { pocPhone: { contains: filters.search } },
        { secondaryPocPhone: { contains: filters.search } },
        { gstNumber: { contains: filters.search, mode: "insensitive" } }, // ← ADD
      ],
    }),
  };
}

// ─── Repository ───────────────────────────────────────────────────────────────
class CustomerRepository implements ICustomerRepository {
  // ─── Search ───────────────────────────────────────────────────────────────
  async searchCustomers(
    q: string,
    limit: number,
    homeBranchFilter?: CustomerFilters["homeBranchFilter"],
  ): Promise<ICustomerSearchResult[]> {
    const initials = q.replace(/\s+/g, "").toLowerCase();
    const isInitials =
      /^[a-z]{1,6}$/i.test(initials) &&
      q.split(/\s+/).every((w) => w.length <= 2);

    const rows = await prisma.customer.findMany({
      where: {
        isActive: true,
        ...(homeBranchFilter &&
        "homeBranchId" in homeBranchFilter
          ? { homeBranchId: homeBranchFilter.homeBranchId }
          : {}),
        OR: [
          { companyName: { contains: q, mode: "insensitive" } },
          { pocName: { contains: q, mode: "insensitive" } },
          { pocPhone: { contains: q } },
          { secondaryPocPhone: { contains: q } },
          { pocEmail: { contains: q, mode: "insensitive" } },
          { gstNumber: { contains: q, mode: "insensitive" } },
          { customerId: { contains: q, mode: "insensitive" } },
          { city: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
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
        productCategories: { select: { id: true, name: true } },
      },
      orderBy: { companyName: "asc" },
      take: isInitials ? limit * 4 : limit,
    });

    if (!isInitials) return rows;

    const out: ICustomerSearchResult[] = [];
    for (const c of rows) {
      const ci = c.companyName
        .split(/\s+/)
        .map((w) => w[0]?.toLowerCase() ?? "")
        .join("");
      if (ci.startsWith(initials)) {
        out.push(c);
        if (out.length === limit) break;
      }
    }
    return out;
  }

  // Lightweight search for technicians: only return id + companyName
  async searchCustomersLite(
    q: string,
    limit: number,
    homeBranchFilter?: CustomerFilters["homeBranchFilter"],
  ): Promise<{ id: string; companyName: string }[]> {
    const rows = await prisma.customer.findMany({
      where: {
        isActive: true,
        ...(homeBranchFilter &&
        "homeBranchId" in homeBranchFilter
          ? { homeBranchId: homeBranchFilter.homeBranchId }
          : {}),
        OR: [
          { companyName: { contains: q, mode: "insensitive" } },
          { pocName: { contains: q, mode: "insensitive" } },
          { pocPhone: { contains: q } },
          { secondaryPocPhone: { contains: q } },
          { pocEmail: { contains: q, mode: "insensitive" } },
          { gstNumber: { contains: q, mode: "insensitive" } },
          { customerId: { contains: q, mode: "insensitive" } },
        ],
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

  async findOptions(
    homeBranchFilter?: CustomerFilters["homeBranchFilter"],
  ): Promise<CustomerOption[]> {
    return prisma.customer.findMany({
      where: {
        isActive: true,
        ...(homeBranchFilter &&
        "homeBranchId" in homeBranchFilter
          ? { homeBranchId: homeBranchFilter.homeBranchId }
          : {}),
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
}

export default new CustomerRepository();
