// src/modules/catalog/repository.mts
// ─────────────────────────────────────────────────────────────────────────────
// Single repository for: ProductCategory, IssueType, JobType, CustomerCategory
// ─────────────────────────────────────────────────────────────────────────────
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  // ProductCategory
  IProductCategory,
  IProductCategoryOption,
  CreateProductCategoryData,
  UpdateProductCategoryData,
  ProductCategoryFilters,
  PaginatedResult,
  // IssueType
  IIssueType,
  IIssueTypeOption,
  CreateIssueTypeData,
  UpdateIssueTypeData,
  IssueTypeFilters,
  // JobType
  IJobType,
  IJobTypeOption,
  CreateJobTypeData,
  UpdateJobTypeData,
  JobTypeFilters,
  // CustomerCategory
  ICustomerCategory,
  ICustomerCategoryOption,
  CreateCustomerCategoryData,
  UpdateCustomerCategoryData,
  CustomerCategoryFilters,
  // CustomerType
  ICustomerType,
  ICustomerTypeOption,
  CustomerTypeFilters,
  CreateCustomerTypeData,
  UpdateCustomerTypeData,

} from "./interface.mts";

// ─── Select shapes ────────────────────────────────────────────────────────────

const productCategorySelect = {
  id: true,
  name: true,
  isDefault: true,
  isOther: true,
  sortOrder: true,
} satisfies Prisma.ProductCategorySelect;

const issueTypeSelect = {
  id: true,
  name: true,
  isDefault: true,
  isOther: true,
  sortOrder: true,
  productCategoryId: true,
  productCategory: { select: { id: true, name: true } },
} satisfies Prisma.IssueTypeSelect;

const jobTypeSelect = {
  id: true,
  name: true,
  isDefault: true,
  sortOrder: true,
} satisfies Prisma.JobTypeSelect;

const customerCategorySelect = {
  id: true,
  name: true,
  isDefault: true,
  createdAt: true,
} satisfies Prisma.CustomerCategorySelect;

// ─── Helper ───────────────────────────────────────────────────────────────────

function buildMeta(total: number, page: number, limit: number) {
  return { total, page, limit, totalPages: Math.ceil(total / limit) };
}

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCT CATEGORY REPOSITORY
// ══════════════════════════════════════════════════════════════════════════════

class ProductCategoryRepository {
  async findAll(
    f: ProductCategoryFilters,
  ): Promise<PaginatedResult<IProductCategory>> {
    const skip = (f.page - 1) * f.limit;
    const where: Prisma.ProductCategoryWhereInput = {
      ...(f.search && { name: { contains: f.search, mode: "insensitive" } }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.productCategory.findMany({
        where,
        select: productCategorySelect,
        orderBy: { sortOrder: "asc" },
        skip,
        take: f.limit,
      }),
      prisma.productCategory.count({ where }),
    ]);

    return {
      data: data as IProductCategory[],
      meta: buildMeta(total, f.page, f.limit),
    };
  }

  async findAllOptions(): Promise<IProductCategoryOption[]> {
    return prisma.productCategory.findMany({
      select: { id: true, name: true, isOther: true },
      orderBy: { sortOrder: "asc" },
    });
  }

  async findById(id: string): Promise<IProductCategory | null> {
    return prisma.productCategory.findUnique({
      where: { id },
      select: productCategorySelect,
    }) as Promise<IProductCategory | null>;
  }

  async findByName(name: string): Promise<IProductCategory | null> {
    return prisma.productCategory.findUnique({
      where: { name },
      select: productCategorySelect,
    }) as Promise<IProductCategory | null>;
  }

  async create(data: CreateProductCategoryData): Promise<IProductCategory> {
    return prisma.productCategory.create({
      data: {
        name: data.name,
        sortOrder: data.sortOrder,
        isDefault: false,
        isOther: false,
      },
      select: productCategorySelect,
    }) as Promise<IProductCategory>;
  }

  async update(
    id: string,
    data: UpdateProductCategoryData,
  ): Promise<IProductCategory> {
    return prisma.productCategory.update({
      where: { id },
      data,
      select: productCategorySelect,
    }) as Promise<IProductCategory>;
  }

  async delete(id: string): Promise<void> {
    await prisma.productCategory.delete({ where: { id } });
  }

  async countLinkedTickets(id: string): Promise<number> {
    return prisma.ticket.count({ where: { productCategoryId: id } });
  }

  async countLinkedWarranties(id: string): Promise<number> {
    return prisma.warranty.count({ where: { productCategoryId: id } });
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// ISSUE TYPE REPOSITORY
// ══════════════════════════════════════════════════════════════════════════════

class IssueTypeRepository {
  async findAll(f: IssueTypeFilters): Promise<PaginatedResult<IIssueType>> {
    const skip = (f.page - 1) * f.limit;
    const where: Prisma.IssueTypeWhereInput = {
      ...(f.search && { name: { contains: f.search, mode: "insensitive" } }),
      ...(f.productCategoryId && { productCategoryId: f.productCategoryId }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.issueType.findMany({
        where,
        select: issueTypeSelect,
        orderBy: { sortOrder: "asc" },
        skip,
        take: f.limit,
      }),
      prisma.issueType.count({ where }),
    ]);

    return {
      data: data as unknown as IIssueType[],
      meta: buildMeta(total, f.page, f.limit),
    };
  }

  // Options filtered by productCategoryId — used in ticket form dropdowns
  async findOptionsByCategory(
    productCategoryId: string,
  ): Promise<IIssueTypeOption[]> {
    return prisma.issueType.findMany({
      where: { productCategoryId },
      select: { id: true, name: true, isOther: true },
      orderBy: { sortOrder: "asc" },
    });
  }
  // repository.mts — IssueTypeRepository
  async createOther(productCategoryId: string): Promise<void> {
    await prisma.issueType.create({
      data: {
        name: "Other Issue",
        productCategoryId,
        isDefault: false,
        isOther: true,
        sortOrder: 9999, // always sorts last
      },
    });
  }
  async findById(id: string): Promise<IIssueType | null> {
    return prisma.issueType.findUnique({
      where: { id },
      select: issueTypeSelect,
    }) as unknown as Promise<IIssueType | null>;
  }

  async findByNameAndCategory(
    name: string,
    productCategoryId: string,
  ): Promise<IIssueType | null> {
    return prisma.issueType.findUnique({
      where: { name_productCategoryId: { name, productCategoryId } },
      select: issueTypeSelect,
    }) as unknown as Promise<IIssueType | null>;
  }

  async create(data: CreateIssueTypeData): Promise<IIssueType> {
    return prisma.issueType.create({
      data: {
        name: data.name,
        sortOrder: data.sortOrder,
        productCategoryId: data.productCategoryId,
        isDefault: false,
        isOther: false,
      },
      select: issueTypeSelect,
    }) as unknown as Promise<IIssueType>;
  }

  async update(id: string, data: UpdateIssueTypeData): Promise<IIssueType> {
    return prisma.issueType.update({
      where: { id },
      data,
      select: issueTypeSelect,
    }) as unknown as Promise<IIssueType>;
  }

  async delete(id: string): Promise<void> {
    await prisma.issueType.delete({ where: { id } });
  }

  async countLinkedTickets(id: string): Promise<number> {
    return prisma.ticket.count({ where: { issueTypeId: id } });
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// JOB TYPE REPOSITORY
// ══════════════════════════════════════════════════════════════════════════════

class JobTypeRepository {
  async findAll(f: JobTypeFilters): Promise<PaginatedResult<IJobType>> {
    const skip = (f.page - 1) * f.limit;
    const where: Prisma.JobTypeWhereInput = {
      ...(f.search && { name: { contains: f.search, mode: "insensitive" } }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.jobType.findMany({
        where,
        select: jobTypeSelect,
        orderBy: { sortOrder: "asc" },
        skip,
        take: f.limit,
      }),
      prisma.jobType.count({ where }),
    ]);

    return {
      data: data as IJobType[],
      meta: buildMeta(total, f.page, f.limit),
    };
  }

  async findAllOptions(): Promise<IJobTypeOption[]> {
    return prisma.jobType.findMany({
      select: { id: true, name: true, isOther: true },
      orderBy: { sortOrder: "asc" },
    });
  }

  async findById(id: string): Promise<IJobType | null> {
    return prisma.jobType.findUnique({
      where: { id },
      select: jobTypeSelect,
    }) as Promise<IJobType | null>;
  }

  async findByName(name: string): Promise<IJobType | null> {
    return prisma.jobType.findUnique({
      where: { name },
      select: jobTypeSelect,
    }) as Promise<IJobType | null>;
  }

  async create(data: CreateJobTypeData): Promise<IJobType> {
    return prisma.jobType.create({
      data: { name: data.name, sortOrder: data.sortOrder, isDefault: false },
      select: jobTypeSelect,
    }) as Promise<IJobType>;
  }

  async update(id: string, data: UpdateJobTypeData): Promise<IJobType> {
    return prisma.jobType.update({
      where: { id },
      data,
      select: jobTypeSelect,
    }) as Promise<IJobType>;
  }

  async delete(id: string): Promise<void> {
    await prisma.jobType.delete({ where: { id } });
  }

  async countLinkedTickets(id: string): Promise<number> {
    return prisma.ticket.count({ where: { jobTypeId: id } });
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOMER CATEGORY REPOSITORY
// ══════════════════════════════════════════════════════════════════════════════

class CustomerCategoryRepository {
  async findAll(
    f: CustomerCategoryFilters,
  ): Promise<PaginatedResult<ICustomerCategory>> {
    const skip = (f.page - 1) * f.limit;
    const where: Prisma.CustomerCategoryWhereInput = {
      ...(f.search && { name: { contains: f.search, mode: "insensitive" } }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.customerCategory.findMany({
        where,
        select: customerCategorySelect,
        orderBy: { name: "asc" },
        skip,
        take: f.limit,
      }),
      prisma.customerCategory.count({ where }),
    ]);

    return {
      data: data as ICustomerCategory[],
      meta: buildMeta(total, f.page, f.limit),
    };
  }

  async findAllOptions(): Promise<ICustomerCategoryOption[]> {
    return prisma.customerCategory.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  async findById(id: string): Promise<ICustomerCategory | null> {
    return prisma.customerCategory.findUnique({
      where: { id },
      select: customerCategorySelect,
    }) as Promise<ICustomerCategory | null>;
  }

  async findByName(name: string): Promise<ICustomerCategory | null> {
    return prisma.customerCategory.findUnique({
      where: { name },
      select: customerCategorySelect,
    }) as Promise<ICustomerCategory | null>;
  }

  async create(data: CreateCustomerCategoryData): Promise<ICustomerCategory> {
    return prisma.customerCategory.create({
      data: { name: data.name, isDefault: data.isDefault },
      select: customerCategorySelect,
    }) as Promise<ICustomerCategory>;
  }

  async update(
    id: string,
    data: UpdateCustomerCategoryData,
  ): Promise<ICustomerCategory> {
    return prisma.customerCategory.update({
      where: { id },
      data,
      select: customerCategorySelect,
    }) as Promise<ICustomerCategory>;
  }

  async delete(id: string): Promise<void> {
    await prisma.customerCategory.delete({ where: { id } });
  }

  async countLinkedCustomers(id: string): Promise<number> {
    return prisma.customer.count({ where: { categoryId: id } });
  }
}

const customerTypeSelect = {
  id: true,
  name: true,
  allowsProductCategory: true,
  isSystem: true,
  isActive: true,
} satisfies Prisma.CustomerTypeSelect;

class CustomerTypeRepository {
  async findAll(
    f: CustomerTypeFilters,
  ): Promise<PaginatedResult<ICustomerType>> {
    const skip = (f.page - 1) * f.limit;
    const where: Prisma.CustomerTypeWhereInput = {
      ...(f.isActive !== undefined && { isActive: f.isActive }),
      ...(f.search && { name: { contains: f.search, mode: "insensitive" } }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.customerType.findMany({
        where,
        select: customerTypeSelect,
        orderBy: { name: "asc" },
        skip,
        take: f.limit,
      }),
      prisma.customerType.count({ where }),
    ]);

    return {
      data: data as ICustomerType[],
      meta: buildMeta(total, f.page, f.limit),
    };
  }

  async findAllOptions(): Promise<ICustomerTypeOption[]> {
    return prisma.customerType.findMany({
      where: { isActive: true },
      select: { id: true, name: true, allowsProductCategory: true },
      orderBy: { name: "asc" },
    });
  }

  async findById(id: string): Promise<ICustomerType | null> {
    return prisma.customerType.findUnique({
      where: { id },
      select: customerTypeSelect,
    }) as Promise<ICustomerType | null>;
  }

  async findByName(name: string): Promise<ICustomerType | null> {
    return prisma.customerType.findUnique({
      where: { name },
      select: customerTypeSelect,
    }) as Promise<ICustomerType | null>;
  }

  async create(data: CreateCustomerTypeData): Promise<ICustomerType> {
    return prisma.customerType.create({
      data: {
        name: data.name,
        allowsProductCategory: data.allowsProductCategory,
        isSystem: false,
        isActive: true,
      },
      select: customerTypeSelect,
    }) as Promise<ICustomerType>;
  }

  async update(
    id: string,
    data: UpdateCustomerTypeData,
  ): Promise<ICustomerType> {
    return prisma.customerType.update({
      where: { id },
      data,
      select: customerTypeSelect,
    }) as Promise<ICustomerType>;
  }

  async delete(id: string): Promise<void> {
    await prisma.customerType.delete({ where: { id } });
  }

  async countLinkedCustomers(id: string): Promise<number> {
    return prisma.customer.count({ where: { customerTypeId: id } });
  }
}

// ─── Singleton exports ────────────────────────────────────────────────────────
export const productCategoryRepository = new ProductCategoryRepository();
export const issueTypeRepository = new IssueTypeRepository();
export const jobTypeRepository = new JobTypeRepository();
export const customerCategoryRepository = new CustomerCategoryRepository();
// Add to singleton exports at the bottom of repository.mts:
export const customerTypeRepository = new CustomerTypeRepository();
