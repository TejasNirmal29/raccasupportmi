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
  PublicCustomerStatus,
} from "./interface.mts";
import type {
  CreateCustomerInputType,
  UpdateCustomerDtoType,
  CustomerListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";
import { resolveCreateBranchId } from "@/lib/branch-scope.mts";
import {
  generatePublicSlug,
  buildPublicStatusPayload,
} from "./public-slug.mts";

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
  ): Promise<ICustomerSearchResult[]> {
    return customerRepository.searchCustomers(q, limit);
  }

  // Lightweight search for technicians: only id + companyName
  async searchCustomersLite(
    q: string,
    limit: number,
  ): Promise<{ id: string; companyName: string }[]> {
    return customerRepository.searchCustomersLite(q, limit);
  }

  // Customer master data is shared across branches; business records retain
  // their own branch scope when they are created or queried.
  // ─── Helpers ──────────────────────────────────────────────────────────────
  private async ensureExists(id: string): Promise<ICustomer> {
    const customer = await customerRepository.findById(id);
    if (!customer) throw new AppError("Customer not found", 404);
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

  private isSlugConflict(err: unknown): boolean {
    if (!err || typeof err !== "object") return false;
    const e = err as { code?: string; meta?: { target?: string[] } };
    return (
      e.code === "P2002" &&
      (e.meta?.target?.includes("publicSlug") ?? false)
    );
  }

  // ─── List ─────────────────────────────────────────────────────────────────
  async getAllCustomers(
    query: CustomerListQueryDtoType,
  ): Promise<PaginatedCustomers> {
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
    });
  }

  async getCustomerOptions(): Promise<CustomerOption[]> {
    return customerRepository.findOptions();
  }

  async getCustomerById(id: string): Promise<ICustomer> {
    return this.ensureExists(id);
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

    // Generate a unique public slug (retry up to 4 times on astronomically
    // unlikely collision; a 72-bit random token makes collision near-impossible).
    let customer: ICustomer | undefined;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        customer = await customerRepository.create({
          customerId,
          companyName: dto.companyName,
          pocName: dto.pocName,
          pocPhone: dto.pocPhone ?? null,
          secondaryPocName: dto.secondaryPocName ?? null,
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
        break;
      } catch (err) {
        if (!this.isSlugConflict(err)) throw err;
      }
    }
    if (!customer) {
      throw new AppError("Could not allocate a unique public link ID. Try again.", 500);
    }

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
    const existing = await this.ensureExists(id);

    const nextSecondaryName =
      dto.secondaryPocName !== undefined
        ? dto.secondaryPocName
        : existing.secondaryPocName;
    const nextSecondaryPhone =
      dto.secondaryPocPhone !== undefined
        ? dto.secondaryPocPhone
        : existing.secondaryPocPhone;
    const nextSecondaryEmail =
      dto.secondaryPocEmail !== undefined
        ? dto.secondaryPocEmail
        : existing.secondaryPocEmail;
    const nextPrimaryPhone =
      dto.pocPhone !== undefined ? dto.pocPhone : existing.pocPhone;
    const nextPrimaryEmail =
      dto.pocEmail !== undefined ? dto.pocEmail : existing.pocEmail;
    if (
      (dto.pocPhone !== undefined || dto.secondaryPocPhone !== undefined) &&
      nextPrimaryPhone &&
      nextSecondaryPhone &&
      nextPrimaryPhone === nextSecondaryPhone
    ) {
      throw new AppError("Secondary contact number must differ from primary", 400);
    }
    if (
      (dto.pocEmail !== undefined || dto.secondaryPocEmail !== undefined) &&
      nextPrimaryEmail &&
      nextSecondaryEmail &&
      nextPrimaryEmail.toLowerCase() === nextSecondaryEmail.toLowerCase()
    ) {
      throw new AppError("Secondary contact email must differ from primary", 400);
    }
    const normalizeContact = (value?: string | null) =>
      value?.trim().toLowerCase() || null;
    const secondaryContactChanged =
      normalizeContact(nextSecondaryName) !==
        normalizeContact(existing.secondaryPocName) ||
      normalizeContact(nextSecondaryPhone) !==
        normalizeContact(existing.secondaryPocPhone) ||
      normalizeContact(nextSecondaryEmail) !==
        normalizeContact(existing.secondaryPocEmail);
    if (
      secondaryContactChanged &&
      (nextSecondaryPhone || nextSecondaryEmail) &&
      !nextSecondaryName
    ) {
      throw new AppError(
        "Enter the secondary contact name when adding a number or email",
        400,
      );
    }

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
      pocPhone: dto.pocPhone,
      secondaryPocName: dto.secondaryPocName,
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

    const contactFields = new Set([
      "pocName",
      "pocPhone",
      "pocEmail",
      "secondaryPocName",
      "secondaryPocPhone",
      "secondaryPocEmail",
    ]);
    const contactFieldsChanged = Object.keys(dto).filter((field) =>
      contactFields.has(field),
    );
    const nonContactChanges = Object.fromEntries(
      Object.entries(dto).filter(([field]) => !contactFields.has(field)),
    );

    void AuditService.log({
      action: AuditAction.CUSTOMER_UPDATED,
      entityType: "Customer",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        changes: nonContactChanges,
        ...(contactFieldsChanged.length > 0 && { contactFieldsChanged }),
      },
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
    } = filters ?? {};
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
      })
      .then((result) => result.data);
  }

  // ─── Public status link ─────────────────────────────────────────────────────

  async getPublicSlug(
    id: string,
    actor: JWTPayload,
  ): Promise<{ publicSlug: string | null }> {
    await this.ensureExists(id);
    const raw = await prisma.customer.findUnique({
      where: { id },
      select: { publicSlug: true },
    });
    return { publicSlug: raw?.publicSlug ?? null };
  }

  async regeneratePublicSlug(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<{ publicSlug: string }> {
    const existing = await this.ensureExists(id);
    let next = generatePublicSlug();
    let assigned = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await customerRepository.rotatePublicSlug(id, next);
        assigned = true;
        break;
      } catch (err) {
        if (!this.isSlugConflict(err)) throw err;
        next = generatePublicSlug();
      }
    }
    if (!assigned) {
      throw new AppError("Could not generate a unique public link. Try again.", 500);
    }

    void AuditService.log({
      action: AuditAction.CUSTOMER_UPDATED,
      entityType: "Customer",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { companyName: existing.companyName, regeneratedPublicSlug: true },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] CUSTOMER_UPDATED (publicSlug) failed:", err));

    return { publicSlug: next };
  }

  async getPublicStatus(slug: string): Promise<PublicCustomerStatus> {
    const [row, productCategories] = await Promise.all([
      customerRepository.findByPublicSlug(slug),
      prisma.productCategory.findMany({
        select: { id: true, name: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);
    if (!row || !row.portalEnabled) throw new AppError("Not found", 404);
    return buildPublicStatusPayload({ ...row, productCategories });
  }
}

export default new CustomerService();
