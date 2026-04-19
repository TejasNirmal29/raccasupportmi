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
  pocEmail: true,
  city: true,
  address: true,
  gstNumber: true,
  gstImageUrl: true,
  isActive: true,
  categoryId: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true, prefix: true } },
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
    ...(filters.search && {
      OR: [
        { companyName: { contains: filters.search, mode: "insensitive" } },
        { pocName: { contains: filters.search, mode: "insensitive" } },
        { city: { contains: filters.search, mode: "insensitive" } },
        { pocEmail: { contains: filters.search, mode: "insensitive" } },
      ],
    }),
  };
}

// ─── Repository ───────────────────────────────────────────────────────────────
class CustomerRepository implements ICustomerRepository {
  // ─── repository.mts (method) ──────────────────────────────────────────────────
  //
  // Perf strategy for 1000+ rows:
  //  • All OR branches target indexed columns → PG runs parallel index scans
  //  • isInitials detection limits JS post-filter to abbreviation queries only
  //  • take: limit*4 only when initials mode; otherwise exact limit from DB
  //
  async searchCustomers(
    q: string,
    limit: number,
  ): Promise<ICustomerSearchResult[]> {
    // Initials detection: "rsm" / "R S M" — all words single/double char, no digits
    const initials = q.replace(/\s+/g, "").toLowerCase();
    const isInitials =
      /^[a-z]{1,6}$/i.test(initials) &&
      q.split(/\s+/).every((w) => w.length <= 2);

    const rows = await prisma.customer.findMany({
      where: {
        isActive: true,
        OR: [
          { companyName: { contains: q, mode: "insensitive" } }, // @@index([isActive, companyName])
          { pocName: { contains: q, mode: "insensitive" } },
          { pocPhone: { contains: q } }, // @@index([pocPhone])
          { pocEmail: { contains: q, mode: "insensitive" } }, // @@index([pocEmail])
        ],
      },
      select: {
        id: true,
        customerId: true,
        companyName: true,
        pocName: true,
        pocPhone: true,
        pocEmail: true,
        city: true,
      },
      orderBy: { companyName: "asc" },
      take: isInitials ? limit * 4 : limit,
    });

    if (!isInitials) return rows;

    // JS pass — initials only (e.g. "rsm" → "Racca Support Mumbai")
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

  async findAll(filters: CustomerFilters): Promise<PaginatedCustomers> {
    const page = Math.max(filters.page, 1);
    const limit = Math.max(filters.limit, 1);
    const skip = (page - 1) * limit;
    const where = buildWhere(filters);

    const [data, total] = await prisma.$transaction([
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

  async findOptions(): Promise<CustomerOption[]> {
    const rows = await prisma.customer.findMany({
      where: { isActive: true },
      select: {
        id: true,
        customerId: true,
        companyName: true,
        pocName: true,
        pocPhone: true,
        city: true,
        category: { select: { id: true, name: true } },
      },
      orderBy: { companyName: "asc" },
    });
    return rows;
  }

  async findById(id: string): Promise<ICustomer | null> {
    const raw = await prisma.customer.findUnique({
      where: { id },
      select: customerSelect,
    });
    return raw ? mapCustomer(raw) : null;
  }

  async create(data: CreateCustomerData): Promise<ICustomer> {
    const raw = await prisma.customer.create({
      data: {
        customerId: data.customerId,
        companyName: data.companyName,
        pocName: data.pocName,
        pocPhone: data.pocPhone,
        pocEmail: data.pocEmail,
        city: data.city,
        address: data.address,
        gstNumber: data.gstNumber,
        gstImageUrl: data.gstImageUrl,
        categoryId: data.categoryId,
      },
      select: customerSelect,
    });
    return mapCustomer(raw);
  }

  async update(id: string, data: UpdateCustomerData): Promise<ICustomer> {
    const raw = await prisma.customer.update({
      where: { id },
      data,
      select: customerSelect,
    });
    return mapCustomer(raw);
  }

  async softDelete(id: string): Promise<void> {
    await prisma.customer.update({
      where: { id },
      data: { isActive: false },
    });
  }
}

export default new CustomerRepository();
