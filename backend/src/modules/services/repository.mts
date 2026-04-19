// src/modules/product-category/repository.mts
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  IProductCategoryRepository,
  IProductCategory,
  IProductCategoryOption,
  CreateProductCategoryData,
  UpdateProductCategoryData,
  ProductCategoryFilters,
  PaginatedProductCategories,
} from "./interface.mts";

const productCategorySelect = {
  id:        true,
  name:      true,
  isActive:  true,
  isDefault: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductCategorySelect;

class ProductCategoryRepository implements IProductCategoryRepository {
  async findAll(filters: ProductCategoryFilters): Promise<PaginatedProductCategories> {
    const page  = filters.page  > 0 ? filters.page  : 1;
    const limit = filters.limit > 0 ? filters.limit : 10;
    const skip  = (page - 1) * limit;

    const where: Prisma.ProductCategoryWhereInput = {
      ...(filters.isActive !== undefined && { isActive: filters.isActive }),
      ...(filters.search && { name: { contains: filters.search, mode: "insensitive" } }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.productCategory.findMany({
        where,
        select:  productCategorySelect,
        orderBy: { sortOrder: "asc" },
        skip,
        take:    limit,
      }),
      prisma.productCategory.count({ where }),
    ]);

    return {
      data: data as IProductCategory[],
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findAllOptions(): Promise<IProductCategoryOption[]> {
    return prisma.productCategory.findMany({
      where:   { isActive: true },
      select:  { id: true, name: true },
      orderBy: { sortOrder: "asc" },
    });
  }

  async findById(id: string): Promise<IProductCategory | null> {
    return prisma.productCategory.findUnique({
      where:  { id },
      select: productCategorySelect,
    }) as Promise<IProductCategory | null>;
  }

  async findByName(name: string): Promise<IProductCategory | null> {
    return prisma.productCategory.findUnique({
      where:  { name },
      select: productCategorySelect,
    }) as Promise<IProductCategory | null>;
  }

  async create(data: CreateProductCategoryData): Promise<IProductCategory> {
    return prisma.productCategory.create({
      data: { name: data.name, sortOrder: data.sortOrder, isActive: true, isDefault: false },
      select: productCategorySelect,
    }) as Promise<IProductCategory>;
  }

  async update(id: string, data: UpdateProductCategoryData): Promise<IProductCategory> {
    return prisma.productCategory.update({
      where:  { id },
      data,
      select: productCategorySelect,
    }) as Promise<IProductCategory>;
  }

  async delete(id: string): Promise<void> {
    await prisma.productCategory.delete({ where: { id } });
  }
}

export default new ProductCategoryRepository();
