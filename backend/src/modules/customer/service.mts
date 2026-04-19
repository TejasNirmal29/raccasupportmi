// src/modules/customer/service.mts
import { AuditAction } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import customerRepository from "./repository.mts";
import { deleteGstFile } from "@/middlewares/upload.mts";
import type {
  ICustomer,
  PaginatedCustomers,
  CustomerOption,
  ICustomerSearchResult,
} from "./interface.mts";
import type {
  CreateCustomerInputType,
  UpdateCustomerDtoType,
  CustomerListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { log } from "console";

class CustomerService {
  async searchCustomers(
    q: string,
    limit: number,
  ): Promise<ICustomerSearchResult[]> {
    return customerRepository.searchCustomers(q, limit);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async ensureExists(id: string): Promise<ICustomer> {
    const customer = await customerRepository.findById(id);
    if (!customer) throw new AppError("Customer not found", 404);
    return customer;
  }

  private async ensureCategoryExists(categoryId: string): Promise<string> {
    const cat = await prisma.customerCategory.findUnique({
      where: { id: categoryId },
      select: { id: true, prefix: true },
    });
    if (!cat) throw new AppError("Company category not found", 404);
    return cat.prefix;
  }

  private async generateCustomerId(): Promise<string> {
    // Atomic increment via upsert on IdCounter
    const counter = await prisma.idCounter.upsert({
      where: { prefix: "CUS" },
      update: { lastValue: { increment: 1 } },
      create: { prefix: "CUS", lastValue: 1 },
    });
    return `CUS-${String(counter.lastValue).padStart(4, "0")}`;
  }

  // ─── List ────────────────────────────────────────────────────────────────
  async getAllCustomers(
    query: CustomerListQueryDtoType,
  ): Promise<PaginatedCustomers> {
    return customerRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      city: query.city,
      categoryId: query.categoryId,
      isActive: query.isActive,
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
    // Validate category & generate ID

    const customerId = await this.generateCustomerId();

    // GST uniqueness check
    if (dto.gstNumber) {
      const existing = await prisma.customer.findUnique({
        where: { gstNumber: dto.gstNumber },
        select: { id: true, isActive: true },
      });
      if (existing) {
        throw new AppError(
          `A customer with GST number ${dto.gstNumber} already exists`,
          409,
        );
      }
    }
log("Creating customer with categoryId:", dto.categoryId);
    const customer = await customerRepository.create({
      customerId,
      companyName: dto.companyName,
      pocName: dto.pocName,
      pocPhone: dto.pocPhone,
      pocEmail: dto.pocEmail,
      city: dto.city,
      address: dto.address,
      gstNumber: dto.gstNumber,
      gstImageUrl: dto.gstImageUrl,
      categoryId: dto.categoryId,
    });

    void AuditService.log({
      action: AuditAction.CUSTOMER_CREATED,
      entityType: "Customer",
      entityId: customer.id,
      performedById: actor.id,
      detail: {
        companyName: customer.companyName,
        customerId: customer.customerId,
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
    console.log("Creating customer with categoryId:", dto);
    if (dto.categoryId) await this.ensureCategoryExists(dto.categoryId);

    // GST uniqueness check on change
    if (dto.gstNumber && dto.gstNumber !== existing.gstNumber) {
      const conflict = await prisma.customer.findUnique({
        where: { gstNumber: dto.gstNumber },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new AppError(
          `A customer with GST number ${dto.gstNumber} already exists`,
          409,
        );
      }
    }

    const gstFileWillChange =
      !!dto.gstImageUrl &&
      !!existing.gstImageUrl &&
      dto.gstImageUrl !== existing.gstImageUrl;

    const updated = await customerRepository.update(id, {
      ...dto,
      ...(dto.gstImageUrl && { gstImageUrl: dto.gstImageUrl }),
    });

    if (gstFileWillChange) deleteGstFile(existing.gstImageUrl!);

    void AuditService.log({
      action: AuditAction.CUSTOMER_UPDATED,
      entityType: "Customer",
      entityId: id,
      performedById: actor.id,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] CUSTOMER_UPDATED failed:", err));

    return updated;
  }

  // ─── Delete ───────────────────────────────────────────────────────────────
  // Hard-delete guard: only isSystemAdmin actors may delete.
  // Enforced here AND at router level via requireSystemAdmin.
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

    await customerRepository.softDelete(id);

    if (existing.gstImageUrl) deleteGstFile(existing.gstImageUrl);

    void AuditService.log({
      action: AuditAction.CUSTOMER_DELETED,
      entityType: "Customer",
      entityId: id,
      performedById: actor.id,
      detail: { companyName: existing.companyName },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] CUSTOMER_DELETED failed:", err));
  }
}

export default new CustomerService();
