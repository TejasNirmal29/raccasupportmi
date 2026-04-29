// src/modules/catalog/service.mts
// ─────────────────────────────────────────────────────────────────────────────
// Single service for: ProductCategory, IssueType, JobType, CustomerCategory
// ─────────────────────────────────────────────────────────────────────────────
import { AuditAction, Prisma, ActorType } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  productCategoryRepository,
  issueTypeRepository,
  jobTypeRepository,
  customerCategoryRepository,
  customerTypeRepository,
} from "./repository.mts";
import type {
  // ProductCategory
  IProductCategory,
  IProductCategoryOption,
  PaginatedResult,
  // IssueType
  IIssueType,
  IIssueTypeOption,
  // JobType
  IJobType,
  IJobTypeOption,
  // CustomerCategory
  ICustomerCategory,
  ICustomerCategoryOption,
  // CustomerType
  ICustomerType,
  ICustomerTypeOption,
} from "./interface.mts";
import type {
  // ProductCategory
  CreateProductCategoryDtoType,
  UpdateProductCategoryDtoType,
  ProductCategoryListQueryDtoType,
  // IssueType
  CreateIssueTypeDtoType,
  UpdateIssueTypeDtoType,
  IssueTypeListQueryDtoType,
  IssueTypeOptionQueryDtoType,
  // JobType
  CreateJobTypeDtoType,
  UpdateJobTypeDtoType,
  JobTypeListQueryDtoType,
  // CustomerCategory
  CreateCustomerCategoryDtoType,
  UpdateCustomerCategoryDtoType,
  CustomerCategoryListQueryDtoType,
  // CustomerType
  CreateCustomerTypeDtoType,
  UpdateCustomerTypeDtoType,
  CustomerTypeListQueryDtoType,
} from "./dto.mts";

// ─── Shared helper ────────────────────────────────────────────────────────────

function handleUniqueViolation(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    throw new AppError(
      "A record with this name or identifier already exists",
      409,
    );
  }
  throw e;
}

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCT CATEGORY SERVICE
// ══════════════════════════════════════════════════════════════════════════════

class ProductCategoryService {
  async getAll(
    query: ProductCategoryListQueryDtoType,
  ): Promise<PaginatedResult<IProductCategory>> {
    return productCategoryRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
    });
  }

  async getOptions(): Promise<IProductCategoryOption[]> {
    return productCategoryRepository.findAllOptions();
  }

  async getById(id: string): Promise<IProductCategory> {
    const cat = await productCategoryRepository.findById(id);
    if (!cat) throw new AppError("Product category not found", 404);
    return cat;
  }

  // service.mts — ProductCategoryService.create
  async create(
    dto: CreateProductCategoryDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IProductCategory> {
    const existing = await productCategoryRepository.findByName(dto.name);
    if (existing)
      throw new AppError(
        "A product category with this name already exists",
        409,
      );

    let category!: IProductCategory;
    try {
      category = await productCategoryRepository.create({
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    // ── Auto-create the default "Other Issue" for this product category ──
    await issueTypeRepository.createOther(category.id);

    void AuditService.log({
      action: AuditAction.PRODUCT_CATEGORY_CREATED,
      entityType: "ProductCategory",
      entityId: category.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: category.name, sortOrder: category.sortOrder },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] PRODUCT_CATEGORY_CREATED failed:", err),
    );

    return category;
  }

  async update(
    id: string,
    dto: UpdateProductCategoryDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IProductCategory> {
    const existing = await productCategoryRepository.findById(id);
    if (!existing) throw new AppError("Product category not found", 404);

    // Default/Other categories cannot be renamed
    if (
      (existing.isDefault || existing.isOther) &&
      dto.name !== undefined &&
      dto.name !== existing.name
    ) {
      throw new AppError("System categories cannot be renamed", 400);
    }

    if (dto.name !== undefined && dto.name !== existing.name) {
      const taken = await productCategoryRepository.findByName(dto.name);
      if (taken)
        throw new AppError(
          "A product category with this name already exists",
          409,
        );
    }

    let updated!: IProductCategory;
    try {
      updated = await productCategoryRepository.update(id, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.PRODUCT_CATEGORY_UPDATED,
      entityType: "ProductCategory",
      entityId: id,

      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] PRODUCT_CATEGORY_UPDATED failed:", err),
    );

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string): Promise<void> {
    const existing = await productCategoryRepository.findById(id);
    if (!existing) throw new AppError("Product category not found", 404);

    if (existing.isDefault || existing.isOther) {
      throw new AppError("System categories cannot be deleted", 400);
    }

    // Guard: check both tickets and warranties (schema uses Restrict)
    const [ticketCount, warrantyCount] = await Promise.all([
      productCategoryRepository.countLinkedTickets(id),
      productCategoryRepository.countLinkedWarranties(id),
    ]);

    if (ticketCount > 0) {
      throw new AppError(
        `Cannot delete — ${ticketCount} ticket(s) are linked to this category`,
        409,
      );
    }
    if (warrantyCount > 0) {
      throw new AppError(
        `Cannot delete — ${warrantyCount} warranty/warranties are linked to this category`,
        409,
      );
    }

    await productCategoryRepository.delete(id);

    void AuditService.log({
      action: AuditAction.PRODUCT_CATEGORY_DELETED,
      entityType: "ProductCategory",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
    }).catch((err) =>
      console.error("[audit] PRODUCT_CATEGORY_DELETED failed:", err),
    );
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// ISSUE TYPE SERVICE
// ══════════════════════════════════════════════════════════════════════════════

class IssueTypeService {
  async getAll(
    query: IssueTypeListQueryDtoType,
  ): Promise<PaginatedResult<IIssueType>> {
    return issueTypeRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      productCategoryId: query.productCategoryId,
    });
  }

  // Dropdown options scoped to a specific product category
  async getOptions(
    query: IssueTypeOptionQueryDtoType,
  ): Promise<IIssueTypeOption[]> {
    return issueTypeRepository.findOptionsByCategory(query.productCategoryId);
  }

  async getById(id: string): Promise<IIssueType> {
    const issue = await issueTypeRepository.findById(id);
    if (!issue) throw new AppError("Issue type not found", 404);
    return issue;
  }

  async create(
    dto: CreateIssueTypeDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IIssueType> {
    // Check name uniqueness within the same product category
    const existing = await issueTypeRepository.findByNameAndCategory(
      dto.name,
      dto.productCategoryId,
    );
    if (existing) {
      throw new AppError(
        "An issue type with this name already exists in this category",
        409,
      );
    }

    let issueType!: IIssueType;
    try {
      issueType = await issueTypeRepository.create({
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        productCategoryId: dto.productCategoryId,
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.ISSUE_TYPE_CREATED,
      entityType: "IssueType",
      entityId: issueType.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        name: issueType.name,
        productCategoryId: issueType.productCategoryId,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] ISSUE_TYPE_CREATED failed:", err));

    return issueType;
  }

  async update(
    id: string,
    dto: UpdateIssueTypeDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IIssueType> {
    const existing = await issueTypeRepository.findById(id);
    if (!existing) throw new AppError("Issue type not found", 404);

    if (existing.isDefault || existing.isOther) {
      throw new AppError("System issue types cannot be modified", 400);
    }

    // Check name uniqueness within the same category if name is changing
    if (dto.name !== undefined && dto.name !== existing.name) {
      const taken = await issueTypeRepository.findByNameAndCategory(
        dto.name,
        existing.productCategoryId,
      );
      if (taken) {
        throw new AppError(
          "An issue type with this name already exists in this category",
          409,
        );
      }
    }

    let updated!: IIssueType;
    try {
      updated = await issueTypeRepository.update(id, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.ISSUE_TYPE_UPDATED,
      entityType: "IssueType",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] ISSUE_TYPE_UPDATED failed:", err));

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string): Promise<void> {
    const existing = await issueTypeRepository.findById(id);
    if (!existing) throw new AppError("Issue type not found", 404);

    if (existing.isDefault || existing.isOther) {
      throw new AppError("System issue types cannot be deleted", 400);
    }

    const ticketCount = await issueTypeRepository.countLinkedTickets(id);
    if (ticketCount > 0) {
      throw new AppError(
        `Cannot delete — ${ticketCount} ticket(s) are linked to this issue type`,
        409,
      );
    }

    await issueTypeRepository.delete(id);

    void AuditService.log({
      action: AuditAction.ISSUE_TYPE_DELETED,
      entityType: "IssueType",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        name: existing.name,
        productCategoryId: existing.productCategoryId,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] ISSUE_TYPE_DELETED failed:", err));
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// JOB TYPE SERVICE
// ══════════════════════════════════════════════════════════════════════════════

class JobTypeService {
  async getAll(
    query: JobTypeListQueryDtoType,
  ): Promise<PaginatedResult<IJobType>> {
    return jobTypeRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
    });
  }

  async getOptions(): Promise<IJobTypeOption[]> {
    return jobTypeRepository.findAllOptions();
  }

  async getById(id: string): Promise<IJobType> {
    const jobType = await jobTypeRepository.findById(id);
    if (!jobType) throw new AppError("Job type not found", 404);
    return jobType;
  }

  async create(
    dto: CreateJobTypeDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IJobType> {
    const existing = await jobTypeRepository.findByName(dto.name);
    if (existing)
      throw new AppError("A job type with this name already exists", 409);

    let jobType!: IJobType;
    try {
      jobType = await jobTypeRepository.create({
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.JOB_TYPE_CREATED,
      entityType: "JobType",
      entityId: jobType.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: jobType.name, sortOrder: jobType.sortOrder },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] JOB_TYPE_CREATED failed:", err));

    return jobType;
  }

  async update(
    id: string,
    dto: UpdateJobTypeDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IJobType> {
    const existing = await jobTypeRepository.findById(id);
    if (!existing) throw new AppError("Job type not found", 404);

    if (existing.isDefault) {
      throw new AppError("Default job types cannot be modified", 400);
    }

    if (dto.name !== undefined && dto.name !== existing.name) {
      const taken = await jobTypeRepository.findByName(dto.name);
      if (taken)
        throw new AppError("A job type with this name already exists", 409);
    }

    let updated!: IJobType;
    try {
      updated = await jobTypeRepository.update(id, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.JOB_TYPE_UPDATED,
      entityType: "JobType",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] JOB_TYPE_UPDATED failed:", err));

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string): Promise<void> {
    const existing = await jobTypeRepository.findById(id);
    if (!existing) throw new AppError("Job type not found", 404);

    if (existing.isDefault) {
      throw new AppError("Default job types cannot be deleted", 400);
    }

    // jobType on Ticket uses Restrict — pre-check to give a clear error
    const ticketCount = await jobTypeRepository.countLinkedTickets(id);
    if (ticketCount > 0) {
      throw new AppError(
        `Cannot delete — ${ticketCount} ticket(s) are linked to this job type`,
        409,
      );
    }

    await jobTypeRepository.delete(id);

    void AuditService.log({
      action: AuditAction.JOB_TYPE_DELETED,
      entityType: "JobType",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: existing.name },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] JOB_TYPE_DELETED failed:", err));
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOMER CATEGORY SERVICE
// ══════════════════════════════════════════════════════════════════════════════

class CustomerCategoryService {
  async getAll(
    query: CustomerCategoryListQueryDtoType,
  ): Promise<PaginatedResult<ICustomerCategory>> {
    return customerCategoryRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
    });
  }

  async getOptions(): Promise<ICustomerCategoryOption[]> {
    return customerCategoryRepository.findAllOptions();
  }

  async getById(id: string): Promise<ICustomerCategory> {
    const cat = await customerCategoryRepository.findById(id);
    if (!cat) throw new AppError("Customer category not found", 404);
    return cat;
  }

  async create(
    dto: CreateCustomerCategoryDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomerCategory> {
    const byName = await customerCategoryRepository.findByName(dto.name);

    if (byName)
      throw new AppError(
        "A customer category with this name already exists",
        409,
      );

    let category!: ICustomerCategory;
    try {
      category = await customerCategoryRepository.create({
        name: dto.name,
        isDefault: dto.isDefault ?? false,
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.ADMIN_CREATED, // reuse closest action — extend enum later
      entityType: "CustomerCategory",
      entityId: category.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: category.name },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] CUSTOMER_CATEGORY_CREATED failed:", err),
    );

    return category;
  }

  async update(
    id: string,
    dto: UpdateCustomerCategoryDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomerCategory> {
    const existing = await customerCategoryRepository.findById(id);
    if (!existing) throw new AppError("Customer category not found", 404);

    if (dto.name !== undefined && dto.name !== existing.name) {
      const taken = await customerCategoryRepository.findByName(dto.name);
      if (taken)
        throw new AppError(
          "A customer category with this name already exists",
          409,
        );
    }

    let updated!: ICustomerCategory;
    try {
      updated = await customerCategoryRepository.update(id, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.ADMIN_UPDATED,
      entityType: "CustomerCategory",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] CUSTOMER_CATEGORY_UPDATED failed:", err),
    );

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string): Promise<void> {
    const existing = await customerCategoryRepository.findById(id);
    if (!existing) throw new AppError("Customer category not found", 404);

    if (existing.isDefault) {
      throw new AppError("Default customer categories cannot be deleted", 400);
    }

    // Schema uses Restrict — pre-check to give a meaningful error message
    const customerCount =
      await customerCategoryRepository.countLinkedCustomers(id);
    if (customerCount > 0) {
      throw new AppError(
        `Cannot delete — ${customerCount} customer(s) are linked to this category`,
        409,
      );
    }

    await customerCategoryRepository.delete(id);

    void AuditService.log({
      action: AuditAction.ADMIN_DELETED,
      entityType: "CustomerCategory",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: existing.name },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] CUSTOMER_CATEGORY_DELETED failed:", err),
    );
  }
}

class CustomerTypeService {
  async getAll(
    query: CustomerTypeListQueryDtoType,
  ): Promise<PaginatedResult<ICustomerType>> {
    return customerTypeRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      isActive: query.isActive,
    });
  }

  async getOptions(): Promise<ICustomerTypeOption[]> {
    return customerTypeRepository.findAllOptions();
  }

  async getById(id: string): Promise<ICustomerType> {
    const type = await customerTypeRepository.findById(id);
    if (!type) throw new AppError("Customer type not found", 404);
    return type;
  }

  async create(
    dto: CreateCustomerTypeDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomerType> {
    const existing = await customerTypeRepository.findByName(dto.name);
    if (existing)
      throw new AppError("A customer type with this name already exists", 409);

    let customerType!: ICustomerType;
    try {
      customerType = await customerTypeRepository.create({
        name: dto.name,
        allowsProductCategory: dto.allowsProductCategory ?? false,
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.CUSTOMER_TYPE_CREATED,
      entityType: "CustomerType",
      entityId: customerType.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        name: customerType.name,
        allowsProductCategory: customerType.allowsProductCategory,
      },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] CUSTOMER_TYPE_CREATED failed:", err),
    );

    return customerType;
  }

  async update(
    id: string,
    dto: UpdateCustomerTypeDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomerType> {
    const existing = await customerTypeRepository.findById(id);
    if (!existing) throw new AppError("Customer type not found", 404);

    // System types cannot be renamed or have their core flags changed
    if (existing.isSystem) {
      if (dto.name !== undefined && dto.name !== existing.name) {
        throw new AppError("System customer types cannot be renamed", 400);
      }
      if (
        dto.allowsProductCategory !== undefined &&
        dto.allowsProductCategory !== existing.allowsProductCategory
      ) {
        throw new AppError(
          "allowsProductCategory cannot be changed on system customer types",
          400,
        );
      }
    }

    if (dto.name !== undefined && dto.name !== existing.name) {
      const taken = await customerTypeRepository.findByName(dto.name);
      if (taken)
        throw new AppError(
          "A customer type with this name already exists",
          409,
        );
    }

    // Guard: if allowsProductCategory is being switched OFF, the service layer
    // of the customer module will clear productCategories links on next customer
    // update. We just log the intent here — no cascade needed at this layer.

    let updated!: ICustomerType;
    try {
      updated = await customerTypeRepository.update(id, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.allowsProductCategory !== undefined && {
          allowsProductCategory: dto.allowsProductCategory,
        }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      });
    } catch (e) {
      handleUniqueViolation(e);
    }

    void AuditService.log({
      action: AuditAction.CUSTOMER_TYPE_UPDATED,
      entityType: "CustomerType",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] CUSTOMER_TYPE_UPDATED failed:", err),
    );

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string): Promise<void> {
    const existing = await customerTypeRepository.findById(id);
    if (!existing) throw new AppError("Customer type not found", 404);

    if (existing.isSystem) {
      throw new AppError("System customer types cannot be deleted", 400);
    }

    // Schema uses Restrict — pre-check for a clear error message
    const customerCount = await customerTypeRepository.countLinkedCustomers(id);
    if (customerCount > 0) {
      throw new AppError(
        `Cannot delete — ${customerCount} customer(s) are linked to this type`,
        409,
      );
    }

    await customerTypeRepository.delete(id);

    void AuditService.log({
      action: AuditAction.CUSTOMER_TYPE_DELETED,
      entityType: "CustomerType",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: existing.name },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] CUSTOMER_TYPE_DELETED failed:", err),
    );
  }
}

// ─── Singleton exports ────────────────────────────────────────────────────────
export const productCategoryService = new ProductCategoryService();
export const issueTypeService = new IssueTypeService();
export const jobTypeService = new JobTypeService();
export const customerCategoryService = new CustomerCategoryService();
// Add to singleton exports at the bottom of service.mts:
export const customerTypeService = new CustomerTypeService();
