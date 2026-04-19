// src/modules/product-category/service.mts
import { AuditAction, Prisma } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { prisma } from "@/lib/prisma.mts";
import productCategoryRepository from "./repository.mts";
import type {
  IProductCategory,
  IProductCategoryOption,
  PaginatedProductCategories,
} from "./interface.mts";
import type {
  CreateProductCategoryDtoType,
  UpdateProductCategoryDtoType,
  ProductCategoryListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

function handleUniqueViolation(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    throw new AppError("A product category with this name already exists", 409);
  }
  throw e;
}

class ProductCategoryService {
  async getAllCategories(
    query: ProductCategoryListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedProductCategories> {
    // TECHNICIAN should only see active categories (for dropdown use)
    const isActive = actor.role === "TECHNICIAN" ? true : query.isActive;
    return productCategoryRepository.findAll({
      page: query.page, limit: query.limit, isActive, search: query.search,
    });
  }

  async getCategoryOptions(): Promise<IProductCategoryOption[]> {
    return productCategoryRepository.findAllOptions();
  }

  async getCategoryById(id: string): Promise<IProductCategory> {
    const cat = await productCategoryRepository.findById(id);
    if (!cat) throw new AppError("Product category not found", 404);
    return cat;
  }

  async createCategory(
    dto: CreateProductCategoryDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IProductCategory> {
    const existing = await productCategoryRepository.findByName(dto.name);
    if (existing) throw new AppError("A product category with this name already exists", 409);

    let category: IProductCategory;
    try {
      category = await productCategoryRepository.create({
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.PRODUCT_CATEGORY_CREATED,
      entityType: "ProductCategory",
      entityId: category!.id,
      performedById: actor.id,
      detail: { name: category!.name, sortOrder: category!.sortOrder },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] PRODUCT_CATEGORY_CREATED failed:", err));

    return category!;
  }

  async updateCategory(
    id: string,
    dto: UpdateProductCategoryDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IProductCategory> {
    const existing = await productCategoryRepository.findById(id);
    if (!existing) throw new AppError("Product category not found", 404);

    // Default categories can only be toggled (isActive/sortOrder), not renamed
    if (existing.isDefault && dto.name !== undefined && dto.name !== existing.name) {
      throw new AppError(
        "Default categories cannot be renamed. You may only activate, deactivate, or reorder them.",
        400,
      );
    }

    if (dto.name !== undefined && dto.name !== existing.name) {
      const taken = await productCategoryRepository.findByName(dto.name);
      if (taken) throw new AppError("A product category with this name already exists", 409);
    }

    let updated: IProductCategory;
    try {
      updated = await productCategoryRepository.update(id, {
        ...(dto.name      !== undefined && { name:      dto.name }),
        ...(dto.isActive  !== undefined && { isActive:  dto.isActive }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.PRODUCT_CATEGORY_UPDATED,
      entityType: "ProductCategory",
      entityId: id,
      performedById: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] PRODUCT_CATEGORY_UPDATED failed:", err));

    return updated!;
  }

  async deleteCategory(id: string, actor: JWTPayload, ip?: string): Promise<void> {
    const existing = await productCategoryRepository.findById(id);
    if (!existing) throw new AppError("Product category not found", 404);

    if (existing.isDefault) {
      throw new AppError(
        "Default categories cannot be deleted. Deactivate them instead.",
        400,
      );
    }

    const ticketCount = await prisma.ticket.count({ where: { productCategoryId: id } });
    if (ticketCount > 0) {
      throw new AppError(
        `Cannot delete category — ${ticketCount} ticket(s) are linked to it. Deactivate it instead.`,
        400,
      );
    }

    await productCategoryRepository.delete(id);

    void AuditService.log({
      action: AuditAction.PRODUCT_CATEGORY_DELETED,
      entityType: "ProductCategory",
      entityId: id,
      performedById: actor.id,
      detail: { name: existing.name },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] PRODUCT_CATEGORY_DELETED failed:", err));
  }
}

export default new ProductCategoryService();
