// src/modules/customer/service.mts
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import customerRepository from "./repository.mts";
import { deleteGstFile, resolveSafeUploadAbsolutePath, BASE_DIR } from "@/middlewares/upload.mts";
import path from "path";
import type {
  ICustomer,
  PaginatedCustomers,
  CustomerOption,
  ICustomerSearchResult,
  CustomerFilters,
} from "./interface.mts";
import type {
  CreateCustomerInputType,
  UpdateCustomerDtoType,
  CustomerListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";
import {
  assertUserCanAccessBranch,
  canViewAllBranches,
  resolveCreateBranchId,
  resolveHomeBranchFilter,
} from "@/lib/branch-scope.mts";

/** Only accept GST image paths written under the customers upload tree. */
function sanitizeGstImageUrl(
  raw?: string | null,
): string | undefined {
  if (!raw?.trim()) return undefined;
  const absolute = resolveSafeUploadAbsolutePath(raw);
  if (!absolute) return undefined;
  const rel = path
    .relative(BASE_DIR, absolute)
    .split(path.sep)
    .join("/");
  if (!rel.startsWith("customers/")) return undefined;
  return rel;
}

class CustomerService {
  // ─── Search ───────────────────────────────────────────────────────────────
  async searchCustomers(
    q: string,
    limit: number,
    actor: JWTPayload,
    branchIdQuery?: string | null,
  ): Promise<ICustomerSearchResult[]> {
    const homeBranchFilter = await resolveHomeBranchFilter(actor, branchIdQuery);
    return customerRepository.searchCustomers(q, limit, homeBranchFilter);
  }

  // Lightweight search for technicians: only id + companyName
  async searchCustomersLite(
    q: string,
    limit: number,
    actor: JWTPayload,
    branchIdQuery?: string | null,
  ): Promise<{ id: string; companyName: string }[]> {
    const homeBranchFilter = await resolveHomeBranchFilter(actor, branchIdQuery);
    return customerRepository.searchCustomersLite(q, limit, homeBranchFilter);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────
  private async ensureExists(id: string): Promise<ICustomer> {
    const customer = await customerRepository.findById(id);
    if (!customer) throw new AppError("Customer not found", 404);
    return customer;
  }

  private async ensureAccessible(
    id: string,
    actor: JWTPayload,
  ): Promise<ICustomer> {
    const customer = await this.ensureExists(id);
    if (customer.homeBranchId) {
      await assertUserCanAccessBranch(actor, customer.homeBranchId);
    } else if (!(await canViewAllBranches(actor))) {
      throw new AppError(
        "Customer has no home branch; only company-wide users can access it",
        403,
      );
    }
    return customer;
  }

  private async ensureCategoryExists(categoryId: string): Promise<string> {
    const cat = await prisma.customerCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!cat) throw new AppError("Company category not found", 404);
    return cat.id;
  }

  // Resolves a CustomerType and returns it with the allowsProductCategory flag.
  private async resolveCustomerType(
    customerTypeId: string,
  ): Promise<{ id: string; allowsProductCategory: boolean }> {
    const type = await prisma.customerType.findUnique({
      where: { id: customerTypeId },
      select: { id: true, allowsProductCategory: true },
    });
    if (!type) throw new AppError("Customer type not found", 404);
    return type;
  }

  private async generateCustomerId(): Promise<string> {
    const counter = await prisma.idCounter.upsert({
      where: { prefix: "CUS" },
      update: { lastValue: { increment: 1 } },
      create: { prefix: "CUS", lastValue: 1 },
    });
    return `CUS-${String(counter.lastValue).padStart(4, "0")}`;
  }

  // ─── List ─────────────────────────────────────────────────────────────────
  async getAllCustomers(
    query: CustomerListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedCustomers> {
    const homeBranchFilter = await resolveHomeBranchFilter(
      actor,
      query.branchId,
    );
    return customerRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      city: query.city,
      categoryId: query.categoryId,
      customerTypeId: query.customerTypeId,
      isActive: query.isActive,
      pocPhone: query.pocPhone,
      pocEmail: query.pocEmail,
      gstNumber: query.gstNumber,
      ...(Object.keys(homeBranchFilter).length > 0
        ? { homeBranchFilter }
        : {}),
    });
  }

  async getCustomerOptions(actor: JWTPayload): Promise<CustomerOption[]> {
    const homeBranchFilter = await resolveHomeBranchFilter(actor, undefined);
    return customerRepository.findOptions(homeBranchFilter);
  }

  async getCustomerById(id: string, actor?: JWTPayload): Promise<ICustomer> {
    if (!actor) return this.ensureExists(id);
    return this.ensureAccessible(id, actor);
  }

  // ─── Create ──────────────────────────────────────────────────────────────
  async createCustomer(
    dto: CreateCustomerInputType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomer> {
    const customerId = await this.generateCustomerId();
    const customerType = await this.resolveCustomerType(dto.customerTypeId);

    // ← DELETE the gstNumber uniqueness block entirely (lines ~56–63)

    const productCategoryIds = customerType.allowsProductCategory
      ? (dto.productCategoryIds ?? [])
      : [];

    const homeBranchId = await resolveCreateBranchId(actor, null);

    const customer = await customerRepository.create({
      customerId,
      companyName: dto.companyName,
      pocName: dto.pocName,
      pocPhone: dto.pocPhone ?? null,
      secondaryPocPhone: dto.secondaryPocPhone ?? null,
      pocEmail: dto.pocEmail,
      secondaryPocEmail: dto.secondaryPocEmail ?? null,
      city: dto.city,
      address: dto.address,
      gmapLink: dto.gmapLink,
      gstNumber: dto.gstNumber,
      gstImageUrl: sanitizeGstImageUrl(dto.gstImageUrl),
      categoryId: dto.categoryId,
      customerTypeId: dto.customerTypeId,
      productCategoryIds,
      homeBranchId,
      isActive: dto.isActive ?? true,
    });

    void AuditService.log({
      action: AuditAction.CUSTOMER_CREATED,
      entityType: "Customer",
      entityId: customer.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        companyName: customer.companyName,
        customerId: customer.customerId,
        customerTypeId: customer.customerTypeId,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] CUSTOMER_CREATED failed:", err));

    return customer;
  }

  // ─── Update ──────────────────────────────────────────────────────────────
  async updateCustomer(
    id: string,
    dto: UpdateCustomerDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomer> {
    const existing = await this.ensureAccessible(id, actor);

    if (dto.categoryId) await this.ensureCategoryExists(dto.categoryId);

    // ← DELETE the gst uniqueness check block entirely (lines ~98–107)

    let productCategoryIds: string[] | undefined;

    const effectiveTypeId = dto.customerTypeId ?? existing.customerTypeId;

    if (dto.customerTypeId || dto.productCategoryIds !== undefined) {
      // Need to resolve the effective type to check allowsProductCategory
      const effectiveType = dto.customerTypeId
        ? await this.resolveCustomerType(dto.customerTypeId)
        : existing.customerType;

      if (effectiveType.allowsProductCategory) {
        // If productCategoryIds is supplied, use it; otherwise leave M2M untouched
        productCategoryIds = dto.productCategoryIds;
      } else {
        // Type does not allow product categories — clear all existing links
        productCategoryIds = [];
      }
    } else {
      // No type change and no explicit productCategoryIds → leave M2M alone
      productCategoryIds = undefined;
    }

    const nextGstImageUrl =
      dto.gstImageUrl !== undefined
        ? sanitizeGstImageUrl(dto.gstImageUrl)
        : undefined;

    const gstFileWillChange =
      !!nextGstImageUrl &&
      !!existing.gstImageUrl &&
      nextGstImageUrl !== existing.gstImageUrl;

    const updated = await customerRepository.update(id, {
      companyName: dto.companyName,
      pocName: dto.pocName,
      pocPhone: dto.pocPhone ?? null,
      secondaryPocPhone: dto.secondaryPocPhone,
      pocEmail: dto.pocEmail,
      secondaryPocEmail: dto.secondaryPocEmail,
      city: dto.city,
      address: dto.address,
      gmapLink: dto.gmapLink,
      portalEnabled: dto.portalEnabled,
      gstNumber: dto.gstNumber,
      gstImageUrl: nextGstImageUrl,
      isActive: dto.isActive,
      categoryId: dto.categoryId,
      customerTypeId: dto.customerTypeId,
      productCategoryIds,
    });

    if (gstFileWillChange) deleteGstFile(existing.gstImageUrl!);

    void AuditService.log({
      action: AuditAction.CUSTOMER_UPDATED,
      entityType: "Customer",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] CUSTOMER_UPDATED failed:", err));

    return updated;
  }

  // ─── Delete ───────────────────────────────────────────────────────────────
  async deleteCustomer(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<void> {
    if (!actor.isSystemAdmin) {
      throw new AppError(
        "Only system administrators can delete customers",
        403,
      );
    }

    const existing = await this.ensureExists(id);

    const activeTickets = await prisma.ticket.count({
      where: { customerId: id, status: { not: "DONE" } },
    });
    if (activeTickets > 0) {
      throw new AppError(
        `Cannot delete customer — ${activeTickets} active ticket(s) linked`,
        400,
      );
    }

    await customerRepository.hardDelete(id);

    if (existing.gstImageUrl) deleteGstFile(existing.gstImageUrl);

    void AuditService.log({
      action: AuditAction.CUSTOMER_DELETED,
      entityType: "Customer",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { companyName: existing.companyName },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] CUSTOMER_DELETED failed:", err));
  }

  // ─── Export all customers ────────────────────────────────────────────────────
  async exportAllCustomers(
    filters: Omit<CustomerFilters, "page" | "limit"> | undefined,
    actor: JWTPayload,
  ): Promise<ICustomer[]> {
    const {
      search,
      city,
      categoryId,
      customerTypeId,
      isActive,
      pocPhone,
      pocEmail,
      gstNumber,
      homeBranchFilter: existingFilter,
    } = filters ?? {};
    const homeBranchFilter =
      existingFilter ?? (await resolveHomeBranchFilter(actor, undefined));
    return customerRepository
      .findAll({
        page: 1,
        limit: 999999,
        ...(search !== undefined && { search }),
        ...(city !== undefined && { city }),
        ...(categoryId !== undefined && { categoryId }),
        ...(customerTypeId !== undefined && { customerTypeId }),
        ...(isActive !== undefined && { isActive }),
        ...(pocPhone !== undefined && { pocPhone }),
        ...(pocEmail !== undefined && { pocEmail }),
        ...(gstNumber !== undefined && { gstNumber }),
        ...(Object.keys(homeBranchFilter).length > 0
          ? { homeBranchFilter }
          : {}),
      })
      .then((result) => result.data);
  }
}

export default new CustomerService();
