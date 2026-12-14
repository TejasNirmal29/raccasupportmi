// src/modules/customer-pos/service.mts

import fs from "fs";
import path from "path";
import mime from "mime-types";
import {
  AppModule,
  ActorType,
  AuditAction,
  CustomerPoStatus,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import {
  hasModulePermission,
  loadPermissionsForActor,
} from "@/lib/module-permissions.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR } from "@/middlewares/upload.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertActorCanAccessCustomer,
  assertUserCanAccessBranch,
  resolveBranchFilter,
  resolveCreateBranchId,
} from "@/lib/branch-scope.mts";
import AuditService from "@/utils/audit.service.mts";
import customerPoRepository, {
  customerPoInclude,
  mapCustomerPo,
} from "./repository.mts";
import type {
  ICustomerPurchaseOrder,
  PaginatedCustomerPos,
} from "./interface.mts";
import type {
  CreateCustomerPoDtoType,
  CustomerPoListQueryDtoType,
  UpdateCustomerPoDtoType,
} from "./dto.mts";

export interface CustomerPoFilePayload {
  absolutePath: string;
  downloadName: string;
  contentType: string;
}

export function isQuotationLinkPermitted(
  existingId: string | null,
  requestedId: string | null | undefined,
  canViewQuotations: boolean,
) {
  return !requestedId || requestedId === existingId || canViewQuotations;
}

class CustomerPoService {
  private async canViewQuotations(actor: JWTPayload) {
    const permissions = await loadPermissionsForActor(actor);
    return hasModulePermission(
      permissions,
      AppModule.QUOTATIONS,
      "view",
    );
  }

  private async ensureExists(
    id: string,
    actor?: JWTPayload,
  ): Promise<ICustomerPurchaseOrder> {
    const row = await customerPoRepository.findById(id);
    if (!row) throw new AppError("Customer PO not found", 404);
    if (actor) await assertUserCanAccessBranch(actor, row.branchId);
    return row;
  }

  async list(
    query: CustomerPoListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedCustomerPos> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return customerPoRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      customerId: query.customerId,
      branchId,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<ICustomerPurchaseOrder> {
    return this.ensureExists(id, actor);
  }

  async getFile(
    id: string,
    actor: JWTPayload,
  ): Promise<CustomerPoFilePayload> {
    const row = await this.ensureExists(id, actor);
    if (!row.filePath) {
      throw new AppError("No file attached to this customer PO", 404);
    }

    const relative = row.filePath.replace(/\\/g, "/").replace(/^\/+/, "");
    const absolutePath = path.resolve(BASE_DIR, relative);
    if (
      !absolutePath.startsWith(BASE_DIR + path.sep) &&
      absolutePath !== BASE_DIR
    ) {
      throw new AppError("Invalid file path", 400);
    }
    if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
      throw new AppError("Attached file not found on disk", 404);
    }

    const downloadName =
      row.fileName?.trim() || path.basename(absolutePath) || "customer-po";
    const contentType =
      (mime.lookup(absolutePath) as string | false) ||
      "application/octet-stream";

    return { absolutePath, downloadName, contentType };
  }

  async create(
    dto: CreateCustomerPoDtoType,
    actor: JWTPayload,
  ): Promise<ICustomerPurchaseOrder> {
    const branchId = await resolveCreateBranchId(actor, dto.branchId);

    await assertActorCanAccessCustomer(actor, dto.customerId);

    if (
      dto.quotationId &&
      !isQuotationLinkPermitted(
        null,
        dto.quotationId,
        await this.canViewQuotations(actor),
      )
    ) {
      throw new AppError(
        "Quotes view permission is required to link a quotation",
        403,
      );
    }

    if (dto.quotationId) {
      const quotation = await prisma.quotation.findFirst({
        where: { id: dto.quotationId, isDeleted: false },
        select: { id: true },
      });
      if (!quotation) throw new AppError("Quotation not found", 404);
    }

    const row = await prisma.customerPurchaseOrder.create({
      data: {
        poNumber: dto.poNumber,
        customerId: dto.customerId,
        branchId,
        quotationId: dto.quotationId ?? null,
        receivedDate: dto.receivedDate,
        status: dto.quotationId
          ? CustomerPoStatus.LINKED
          : CustomerPoStatus.RECEIVED,
        filePath: dto.filePath ?? null,
        fileName: dto.fileName ?? null,
        notes: dto.notes ?? null,
        createdByUserId: actor.id,
      },
      include: customerPoInclude,
    });

    void AuditService.log({
      action: AuditAction.CUSTOMER_PO_CREATED,
      entityType: "CustomerPurchaseOrder",
      entityId: row.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { poNumber: row.poNumber, branchId },
    }).catch((err) =>
      console.error("[audit] CUSTOMER_PO_CREATED failed:", err),
    );

    return mapCustomerPo(row);
  }

  async update(
    id: string,
    dto: UpdateCustomerPoDtoType,
    actor: JWTPayload,
  ): Promise<ICustomerPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);

    if (dto.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
    }

    if (dto.customerId) {
      await assertActorCanAccessCustomer(actor, dto.customerId);
    }

    if (
      dto.quotationId &&
      dto.quotationId !== existing.quotationId &&
      !isQuotationLinkPermitted(
        existing.quotationId,
        dto.quotationId,
        await this.canViewQuotations(actor),
      )
    ) {
      throw new AppError(
        "Quotes view permission is required to link a quotation",
        403,
      );
    }

    if (dto.quotationId) {
      const quotation = await prisma.quotation.findFirst({
        where: { id: dto.quotationId, isDeleted: false },
        select: { id: true },
      });
      if (!quotation) throw new AppError("Quotation not found", 404);
    }

    const nextQuotationId =
      dto.quotationId !== undefined ? dto.quotationId : existing.quotationId;

    let nextStatus =
      dto.status ??
      (dto.quotationId !== undefined
        ? nextQuotationId
          ? CustomerPoStatus.LINKED
          : CustomerPoStatus.RECEIVED
        : existing.status);

    // LINKED without a quotation is invalid (form may still send status: LINKED).
    if (!nextQuotationId && nextStatus === CustomerPoStatus.LINKED) {
      nextStatus = CustomerPoStatus.RECEIVED;
    }

    const row = await prisma.customerPurchaseOrder.update({
      where: { id },
      data: {
        ...(dto.poNumber !== undefined && { poNumber: dto.poNumber }),
        ...(dto.customerId && { customerId: dto.customerId }),
        ...(dto.branchId && { branchId: dto.branchId }),
        ...(dto.quotationId !== undefined && { quotationId: dto.quotationId }),
        ...(dto.receivedDate && { receivedDate: dto.receivedDate }),
        status: nextStatus,
        ...(dto.filePath !== undefined && { filePath: dto.filePath }),
        ...(dto.fileName !== undefined && { fileName: dto.fileName }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
      include: customerPoInclude,
    });

    void AuditService.log({
      action: AuditAction.CUSTOMER_PO_UPDATED,
      entityType: "CustomerPurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: Object.keys(dto), poNumber: existing.poNumber },
    }).catch((err) =>
      console.error("[audit] CUSTOMER_PO_UPDATED failed:", err),
    );

    return mapCustomerPo(row);
  }

  async softDelete(
    id: string,
    actor: JWTPayload,
  ): Promise<ICustomerPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);

    await prisma.customerPurchaseOrder.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });

    void AuditService.log({
      action: AuditAction.CUSTOMER_PO_DELETED,
      entityType: "CustomerPurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { poNumber: existing.poNumber },
    }).catch((err) =>
      console.error("[audit] CUSTOMER_PO_DELETED failed:", err),
    );

    return existing;
  }
}

export default new CustomerPoService();
