// src/modules/customer-pos/service.mts

import fs from "fs";
import path from "path";
import mime from "mime-types";
import {
  AppModule,
  AuditAction,
  CustomerPoStatus,
  DeliveryChallanStatus,
  QuotationLineType,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import {
  hasModulePermission,
  loadPermissionsForActor,
} from "@/lib/module-permissions.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR } from "@/middlewares/upload.mts";
import {
  resolveConfinedCustomerPoFilePath,
  safeUnlinkCustomerPoFile,
} from "./upload.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  dualCreatorFields,
  resolveActorType,
} from "@/utils/actor-creator.mts";
import { auditPerformerFields } from "@/utils/audit.service.mts";
import { ensureCatalogProductsForUnlinkedLines } from "@modules/inventory/product-validate.mts";
import { resolveCustomerContactPhone } from "@modules/delivery-challans/service.mts";
import {
  assertActorCanAccessCustomer,
  assertUserCanAccessBranch,
  resolveBranchFilter,
  resolveCreateBranchId,
} from "@/lib/branch-scope.mts";
import AuditService from "@/utils/audit.service.mts";
import inventoryService from "@modules/inventory/service.mts";
import type { InventoryProductSearchQueryDtoType } from "@modules/inventory/dto.mts";
import type { IProductSearchResult } from "@modules/inventory/interface.mts";
import customerPoRepository, {
  customerPoInclude,
  mapCustomerPo,
} from "./repository.mts";
import type {
  ICustomerPoDeliveryChallanPrefill,
  ICustomerPoDeliveryChallanPrefillLine,
  ICustomerPurchaseOrder,
  PaginatedCustomerPos,
} from "./interface.mts";
import type {
  CreateCustomerPoDtoType,
  CustomerPoLineInputType,
  CustomerPoListQueryDtoType,
  ReviseCustomerPoDtoType,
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

export interface QuotationLinkTarget {
  id: string;
  customerId: string;
  branchId: string | null;
  createdByTechId: string | null;
}

export function validateQuotationLinkAccess(
  quotation: QuotationLinkTarget,
  targetCustomerId: string,
  actor: Pick<JWTPayload, "id" | "role">,
  canAccessQuoteBranch: boolean,
): void {
  if (quotation.customerId !== targetCustomerId) {
    throw new AppError(
      "Selected quotation does not belong to the selected customer",
      400,
    );
  }
  if (!quotation.branchId) {
    throw new AppError("Quotation has no branch assigned", 500);
  }
  if (!canAccessQuoteBranch) {
    throw new AppError(
      "You do not have access to the selected quotation's branch",
      403,
    );
  }
  if (
    actor.role === "TECHNICIAN" &&
    quotation.createdByTechId !== actor.id
  ) {
    throw new AppError(
      "You do not have permission to link this quotation",
      403,
    );
  }
}

export interface CustomerPoDcPrefillSource {
  id: string;
  poNumber: string;
  receivedDate: Date;
  branchId: string;
  customerId: string;
  quotationId: string | null;
  customer: {
    companyName: string;
    address: string | null;
    city: string | null;
    pocName: string | null;
    pocPhone: string | null;
    secondaryPocName?: string | null;
    secondaryPocPhone?: string | null;
    gstNumber: string | null;
  };
  quotation: {
    id: string;
    quoteNo: string;
    isDeleted: boolean;
  } | null;
  lines: Array<{
    id: string;
    productId: string;
    description: string;
    sku: string | null;
    hsnSac: string | null;
    uom: string | null;
    orderedQty: unknown;
    dispatchedQty?: number;
    draftReservedQty?: number;
    product: {
      name: string;
      sku: string | null;
      requireSerialNumbers?: boolean;
    } | null;
  }>;
}

export function mapCustomerPoToDcPrefill(
  row: CustomerPoDcPrefillSource,
): ICustomerPoDeliveryChallanPrefill {
  const activeQuotation =
    row.quotation && !row.quotation.isDeleted ? row.quotation : null;

  const lines: ICustomerPoDeliveryChallanPrefillLine[] = (row.lines ?? []).map(
    (line) => {
      const orderedQty = Number(line.orderedQty) || 0;
      const dispatchedQty = Number(line.dispatchedQty) || 0;
      const draftReservedQty = Number(line.draftReservedQty) || 0;
      const remainingQty = Math.max(0, orderedQty - dispatchedQty - draftReservedQty);
      return {
        customerPoLineId: line.id,
        productId: line.productId,
        productName: line.product?.name ?? line.description,
        sku: line.sku ?? line.product?.sku ?? null,
        description: line.description,
        hsnSac: line.hsnSac ?? null,
        uom: line.uom ?? null,
        orderedQty,
        dispatchedQty,
        draftReservedQty,
        remainingQty,
        quantity: remainingQty,
        requireSerialNumbers: line.product?.requireSerialNumbers ?? true,
      };
    },
  );

  const primaryPhone = String(row.customer.pocPhone ?? "").trim();
  const secondaryPhone = String(row.customer.secondaryPocPhone ?? "").trim();
  const resolvedPocPhone =
    primaryPhone || (!row.customer.secondaryPocName ? secondaryPhone : "") || null;

  return {
    poId: row.id,
    poNumber: row.poNumber,
    receivedDate: row.receivedDate,
    branchId: row.branchId,
    customerId: row.customerId,
    companyName: row.customer.companyName,
    address: row.customer.address ?? null,
    city: row.customer.city ?? null,
    pocName: row.customer.pocName ?? null,
    pocPhone: resolvedPocPhone,
    gstNumber: row.customer.gstNumber ?? null,
    quotationId: activeQuotation?.id ?? null,
    quoteNo: activeQuotation?.quoteNo ?? null,
    hasLinkedProducts: lines.length > 0,
    lines,
  };
}

export async function applyCustomerPoLineUpdatesInTx(
  tx: {
    $queryRaw: typeof prisma.$queryRaw;
    deliveryChallanLineItem: {
      groupBy: typeof prisma.deliveryChallanLineItem.groupBy;
      findMany: typeof prisma.deliveryChallanLineItem.findMany;
    };
    customerPurchaseOrderLine: {
      deleteMany: typeof prisma.customerPurchaseOrderLine.deleteMany;
      update: typeof prisma.customerPurchaseOrderLine.update;
      create: typeof prisma.customerPurchaseOrderLine.create;
    };
  },
  customerPoId: string,
  nextLinesToWrite: Array<{
    sortOrder: number;
    productId: string;
    description: string;
    sku: string | null;
    uom: string | null;
    hsnSac: string | null;
    orderedQty: number;
  }>,
) {
  const lockedExistingLines = await tx.$queryRaw<
    Array<{
      id: string;
      productId: string;
      description: string;
      orderedQty: number;
    }>
  >`SELECT id, "productId", description, "orderedQty" FROM "customer_purchase_order_lines" WHERE "customerPoId" = ${customerPoId} FOR UPDATE`;

  const lineIds = lockedExistingLines.map((l) => l.id);
  const dispatchedMap = new Map<string, number>();
  const draftMap = new Map<string, number>();
  if (lineIds.length > 0) {
    const [dispatchedGrouped, draftGrouped] = await Promise.all([
      tx.deliveryChallanLineItem.groupBy({
        by: ["customerPoLineId"],
        where: {
          customerPoLineId: { in: lineIds },
          deliveryChallan: {
            isDeleted: false,
            status: DeliveryChallanStatus.DISPATCHED,
            customerPoId,
          },
        },
        _sum: { quantity: true },
      }),
      tx.deliveryChallanLineItem.groupBy({
        by: ["customerPoLineId"],
        where: {
          customerPoLineId: { in: lineIds },
          deliveryChallan: {
            isDeleted: false,
            status: DeliveryChallanStatus.DRAFT,
            customerPoId,
          },
        },
        _sum: { quantity: true },
      }),
    ]);
    for (const row of dispatchedGrouped) {
      if (row.customerPoLineId) {
        dispatchedMap.set(row.customerPoLineId, Number(row._sum.quantity ?? 0));
      }
    }
    for (const row of draftGrouped) {
      if (row.customerPoLineId) {
        draftMap.set(row.customerPoLineId, Number(row._sum.quantity ?? 0));
      }
    }
  }

  const incomingByProduct = new Map(
    nextLinesToWrite.map((l) => [l.productId, l]),
  );

  for (const oldLine of lockedExistingLines) {
    const shipped = dispatchedMap.get(oldLine.id) ?? 0;
    const drafted = draftMap.get(oldLine.id) ?? 0;
    const reserved = shipped + drafted;
    if (reserved > 0) {
      const matchingIncoming = incomingByProduct.get(oldLine.productId);
      if (!matchingIncoming) {
        throw new AppError(
          `Cannot remove or change product "${oldLine.description}" because ${reserved} units are already reserved by Delivery Challans (dispatched: ${shipped}, draft: ${drafted})`,
          400,
        );
      }
      if (matchingIncoming.orderedQty < reserved) {
        throw new AppError(
          `Ordered quantity for "${oldLine.description}" cannot be less than already reserved Delivery Challan quantity (${reserved})`,
          400,
        );
      }
    }
  }

  const existingByProduct = new Map(
    lockedExistingLines.map((l) => [l.productId, l]),
  );
  const incomingProductIds = new Set(
    nextLinesToWrite.map((l) => l.productId),
  );

  const toDeleteIds = lockedExistingLines
    .filter((l) => !incomingProductIds.has(l.productId))
    .map((l) => l.id);

  if (toDeleteIds.length > 0) {
    const draftRefs = await tx.deliveryChallanLineItem.findMany({
      where: {
        customerPoLineId: { in: toDeleteIds },
        deliveryChallan: {
          isDeleted: false,
          status: DeliveryChallanStatus.DRAFT,
          customerPoId,
        },
      },
      select: {
        customerPoLineId: true,
        deliveryChallan: { select: { dcNo: true } },
      },
    });
    if (draftRefs.length > 0) {
      const dcNumbers = [
        ...new Set(draftRefs.map((r) => r.deliveryChallan.dcNo)),
      ].join(", ");
      const firstLine = lockedExistingLines.find(
        (l) => l.id === draftRefs[0]?.customerPoLineId,
      );
      throw new AppError(
        `Cannot remove "${firstLine?.description ?? "PO line"}" because it is referenced by draft Delivery Challan(s): ${dcNumbers}`,
        400,
      );
    }

    await tx.customerPurchaseOrderLine.deleteMany({
      where: { id: { in: toDeleteIds } },
    });
  }

  for (const line of nextLinesToWrite) {
    const prev = existingByProduct.get(line.productId);
    if (prev) {
      await tx.customerPurchaseOrderLine.update({
        where: { id: prev.id },
        data: {
          sortOrder: line.sortOrder,
          description: line.description,
          sku: line.sku,
          uom: line.uom,
          hsnSac: line.hsnSac,
          orderedQty: line.orderedQty,
        },
      });
    } else {
      await tx.customerPurchaseOrderLine.create({
        data: {
          customerPoId,
          ...line,
        },
      });
    }
  }
}

export async function lockCustomerPoHeaderInTx(
  tx: { $queryRaw?: typeof prisma.$queryRaw },
  customerPoId: string,
): Promise<void> {
  if (!tx.$queryRaw) return;
  const rows = await tx.$queryRaw<
    Array<{ id: string }>
  >`SELECT id FROM "customer_purchase_orders" WHERE id = ${customerPoId} AND "isDeleted" = false FOR UPDATE`;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new AppError("Customer PO not found", 404);
  }
}

export async function assertNoLinkedDeliveryChallansInTx(
  tx: Pick<typeof prisma, "deliveryChallan">,
  customerPoId: string,
  actionMessage: string,
): Promise<void> {
  const linkedDc = await tx.deliveryChallan.findFirst({
    where: { customerPoId, isDeleted: false },
    select: { id: true, dcNo: true },
  });
  if (linkedDc) {
    throw new AppError(
      `${actionMessage} (referenced by Delivery Challan ${linkedDc.dcNo})`,
      409,
    );
  }
}

function buildCustomerDerivedShipping(customer: {
  companyName: string | null;
  pocName: string | null;
  pocPhone: string | null;
  secondaryPocName: string | null;
  secondaryPocPhone: string | null;
  address: string | null;
  city: string | null;
  gstNumber: string | null;
}) {
  return {
    shippingCompanyName: customer.companyName ?? null,
    shippingContactName: customer.pocName ?? null,
    shippingPhone: resolveCustomerContactPhone(customer),
    shippingAddress: customer.address ?? null,
    shippingCity: customer.city ?? null,
    shippingGstNumber: customer.gstNumber ?? null,
  };
}

function normalizeShippingVal(v: string | null | undefined): string | null {
  if (v === undefined || v === null || v === "") return null;
  return v;
}

function matchesDerivedShipping(
  dc: {
    shippingCompanyName: string | null;
    shippingContactName: string | null;
    shippingPhone: string | null;
    shippingAddress: string | null;
    shippingCity: string | null;
    shippingGstNumber: string | null;
  },
  derived: ReturnType<typeof buildCustomerDerivedShipping>,
): boolean {
  return (
    normalizeShippingVal(dc.shippingCompanyName) ===
      normalizeShippingVal(derived.shippingCompanyName) &&
    normalizeShippingVal(dc.shippingContactName) ===
      normalizeShippingVal(derived.shippingContactName) &&
    normalizeShippingVal(dc.shippingPhone) ===
      normalizeShippingVal(derived.shippingPhone) &&
    normalizeShippingVal(dc.shippingAddress) ===
      normalizeShippingVal(derived.shippingAddress) &&
    normalizeShippingVal(dc.shippingCity) ===
      normalizeShippingVal(derived.shippingCity) &&
    normalizeShippingVal(dc.shippingGstNumber) ===
      normalizeShippingVal(derived.shippingGstNumber)
  );
}

export async function syncLinkedDraftDeliveryChallansOnPoUpdateInTx(
  tx: Pick<typeof prisma, "deliveryChallan" | "customer">,
  params: {
    customerPoId: string;
    customerChanged: boolean;
    previousCustomerId?: string;
    nextCustomerId: string;
    poNumber?: string;
    receivedDate?: Date;
  },
): Promise<void> {
  const {
    customerPoId,
    customerChanged,
    previousCustomerId,
    nextCustomerId,
    poNumber,
    receivedDate,
  } = params;

  const basePoUpdate: Record<string, unknown> = {};
  if (poNumber !== undefined) {
    basePoUpdate.customerPoNumber = poNumber;
  }
  if (receivedDate !== undefined) {
    basePoUpdate.customerPoDate = receivedDate;
  }

  if (!customerChanged) {
    if (Object.keys(basePoUpdate).length === 0) {
      return;
    }
    await tx.deliveryChallan.updateMany({
      where: {
        customerPoId,
        isDeleted: false,
        status: DeliveryChallanStatus.DRAFT,
      },
      data: basePoUpdate,
    });
    return;
  }

  const nonDraftDc = await tx.deliveryChallan.findFirst({
    where: {
      customerPoId,
      isDeleted: false,
      status: { not: DeliveryChallanStatus.DRAFT },
    },
    select: { id: true, dcNo: true },
  });
  if (nonDraftDc) {
    throw new AppError(
      `Cannot change customer on a Customer PO that has non-draft Delivery Challans (referenced by Delivery Challan ${nonDraftDc.dcNo})`,
      409,
    );
  }

  const customerSelect = {
    companyName: true,
    pocName: true,
    pocPhone: true,
    secondaryPocName: true,
    secondaryPocPhone: true,
    address: true,
    city: true,
    gstNumber: true,
  } as const;

  const nextCustomer = await tx.customer.findFirst({
    where: { id: nextCustomerId, isActive: true },
    select: customerSelect,
  });
  if (!nextCustomer) {
    throw new AppError("Customer not found", 404);
  }

  const draftDcs = await tx.deliveryChallan.findMany({
    where: {
      customerPoId,
      isDeleted: false,
      status: DeliveryChallanStatus.DRAFT,
    },
    select: {
      id: true,
      shippingCompanyName: true,
      shippingContactName: true,
      shippingPhone: true,
      shippingAddress: true,
      shippingCity: true,
      shippingState: true,
      shippingPincode: true,
      shippingGstNumber: true,
    },
  });

  if (draftDcs.length === 0) {
    return;
  }

  const previousCustomer = previousCustomerId
    ? await tx.customer.findFirst({
        where: { id: previousCustomerId },
        select: customerSelect,
      })
    : null;
  const previousDerived = previousCustomer
    ? buildCustomerDerivedShipping(previousCustomer)
    : null;
  const nextDerived = buildCustomerDerivedShipping(nextCustomer);

  for (const dc of draftDcs) {
    const shouldRefreshShipping =
      previousDerived !== null && matchesDerivedShipping(dc, previousDerived);
    await tx.deliveryChallan.update({
      where: { id: dc.id },
      data: {
        ...basePoUpdate,
        customerId: nextCustomerId,
        ...(shouldRefreshShipping ? nextDerived : {}),
      },
    });
  }
}

export type CustomerPoCatalogProduct = Pick<
  IProductSearchResult,
  "id" | "name" | "sku" | "description" | "unit" | "hsnSac"
>;

export function toCustomerPoCatalogProduct(
  product: IProductSearchResult,
): CustomerPoCatalogProduct {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    description: product.description,
    unit: product.unit,
    hsnSac: product.hsnSac,
  };
}

export function isUniquePoNumberError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  if (code !== "P2002") return false;
  const meta = (err as { meta?: { target?: unknown } }).meta;
  const target = meta?.target;
  if (Array.isArray(target)) {
    return (
      target.includes("poNumber") ||
      target.includes("customer_purchase_orders_poNumber_active_key")
    );
  }
  if (typeof target === "string") {
    return (
      target.includes("poNumber") ||
      target.includes("customer_purchase_orders_poNumber_active_key")
    );
  }
  return false;
}

async function assertPoNumberUnique(
  poNumber: string,
  excludeId?: string,
): Promise<void> {
  const existing = await prisma.customerPurchaseOrder.findFirst({
    where: {
      poNumber,
      isDeleted: false,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(`Customer PO number "${poNumber}" already exists`, 409);
  }
}

export async function resolveRootQuotationId(
  tx: {
    quotation: {
      findUnique: (args: {
        where: { id: string };
        select: { id: true; revisedFromId: true };
      }) => Promise<{ id: string; revisedFromId: string | null } | null>;
    };
  },
  quotationId: string,
): Promise<string> {
  let currentId = quotationId;
  const visited = new Set<string>();
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const row = await tx.quotation.findUnique({
      where: { id: currentId },
      select: { id: true, revisedFromId: true },
    });
    if (!row || !row.revisedFromId) {
      return row?.id ?? currentId;
    }
    currentId = row.revisedFromId;
  }
  return currentId;
}

class CustomerPoService {
  async searchCatalogProducts(
    query: InventoryProductSearchQueryDtoType,
  ): Promise<CustomerPoCatalogProduct[]> {
    const products = await inventoryService.searchProducts(query);
    return products.map(toCustomerPoCatalogProduct);
  }
  private async canViewQuotations(actor: JWTPayload) {
    const permissions = await loadPermissionsForActor(actor);
    return hasModulePermission(
      permissions,
      AppModule.QUOTATIONS,
      "view",
    );
  }

  private async canViewDeliveryChallans(actor: JWTPayload) {
    const permissions = await loadPermissionsForActor(actor);
    return hasModulePermission(
      permissions,
      AppModule.DELIVERY_CHALLANS,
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
    const row = await this.ensureExists(id, actor);
    const lineIds = row.lines?.map((l) => l.id) ?? [];
    const canViewDcs = await this.canViewDeliveryChallans(actor);
    const dcBranchFilter = canViewDcs
      ? await resolveBranchFilter(actor)
      : null;

    const [dispatchedMap, draftReservedMap, deliveryChallans] =
      await Promise.all([
        lineIds.length > 0
          ? this.getDispatchedQtyByPoLineIds(id, lineIds)
          : Promise.resolve(new Map<string, number>()),
        lineIds.length > 0
          ? this.getDraftReservedQtyByPoLineIds(id, lineIds)
          : Promise.resolve(new Map<string, number>()),
        canViewDcs
          ? prisma.deliveryChallan.findMany({
              where: {
                customerPoId: id,
                isDeleted: false,
                ...(dcBranchFilter ?? {}),
              },
              select: {
                id: true,
                dcNo: true,
                challanDate: true,
                status: true,
                dispatchDate: true,
                courierCompany: true,
                courierOtherName: true,
                docketNumber: true,
                podStatus: true,
                podReceivedAt: true,
              },
              orderBy: [{ challanDate: "desc" }, { createdAt: "desc" }],
            })
          : Promise.resolve([]),
      ]);
    return {
      ...row,
      deliveryChallans,
      lines: row.lines?.map((l) => {
        const dispatchedQty = dispatchedMap.get(l.id) ?? 0;
        const draftReservedQty = draftReservedMap.get(l.id) ?? 0;
        return {
          ...l,
          dispatchedQty,
          draftReservedQty,
          remainingQty: Math.max(
            0,
            l.orderedQty - dispatchedQty - draftReservedQty,
          ),
        };
      }),
    };
  }

  private async getDispatchedQtyByPoLineIds(
    customerPoId: string,
    lineIds: string[],
    db: {
      deliveryChallanLineItem: {
        groupBy: typeof prisma.deliveryChallanLineItem.groupBy;
      };
    } = prisma,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (lineIds.length === 0) return result;

    const grouped = await db.deliveryChallanLineItem.groupBy({
      by: ["customerPoLineId"],
      where: {
        customerPoLineId: { in: lineIds },
        deliveryChallan: {
          isDeleted: false,
          status: DeliveryChallanStatus.DISPATCHED,
          customerPoId,
        },
      },
      _sum: { quantity: true },
    });

    for (const row of grouped) {
      if (row.customerPoLineId) {
        result.set(row.customerPoLineId, Number(row._sum.quantity ?? 0));
      }
    }
    return result;
  }

  private async resolveAndValidatePoLines(
    linesInput: CustomerPoLineInputType[],
    actor?: JWTPayload,
  ) {
    if (linesInput.length === 0) return [];

    const ensuredLines = await ensureCatalogProductsForUnlinkedLines(
      linesInput,
      actor,
      undefined,
      {
        source: "customer_po_auto",
        requireLinkedProduct: true,
      },
    );

    const seenProducts = new Set<string>();
    for (const line of ensuredLines) {
      const productId = line.productId;
      if (!productId) {
        throw new AppError(
          "Select a catalog product or enter a description",
          400,
        );
      }
      if (seenProducts.has(productId)) {
        throw new AppError(
          "Duplicate product is not allowed within the same Customer PO",
          400,
        );
      }
      seenProducts.add(productId);
    }

    const productIds = Array.from(seenProducts);
    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        isActive: true,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        description: true,
        sku: true,
        unit: true,
        hsnSac: true,
      },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const line of ensuredLines) {
      if (!productMap.has(line.productId!)) {
        throw new AppError(
          "One or more selected products are inactive or not found in catalog",
          400,
        );
      }
    }

    return ensuredLines.map((line, index) => {
      const productId = line.productId!;
      const p = productMap.get(productId)!;
      return {
        sortOrder: index,
        productId,
        description: line.description ?? p.description ?? p.name,
        sku: line.sku !== undefined ? line.sku : (p.sku ?? null),
        uom: line.uom !== undefined ? line.uom : (p.unit ?? null),
        hsnSac: line.hsnSac !== undefined ? line.hsnSac : (p.hsnSac ?? null),
        orderedQty: line.orderedQty,
      };
    });
  }

  private async seedLinesFromQuotation(quotationId: string) {
    const quoteLines = await prisma.quotationLineItem.findMany({
      where: {
        quotationId,
        lineType: QuotationLineType.PRODUCT,
        productId: { not: null },
        product: { isActive: true, deletedAt: null },
      },
      orderBy: { sortOrder: "asc" },
      select: {
        productId: true,
        description: true,
        sku: true,
        uom: true,
        hsnSac: true,
        quantity: true,
        product: {
          select: {
            name: true,
            sku: true,
            unit: true,
            hsnSac: true,
          },
        },
      },
    });

    const byProduct = new Map<
      string,
      {
        sortOrder: number;
        productId: string;
        description: string;
        sku: string | null;
        uom: string | null;
        hsnSac: string | null;
        orderedQty: number;
      }
    >();

    for (const qLine of quoteLines) {
      if (!qLine.productId) continue;
      const qty = Number(qLine.quantity) || 0;
      if (qty <= 0) continue;
      const existing = byProduct.get(qLine.productId);
      if (existing) {
        existing.orderedQty += qty;
      } else {
        byProduct.set(qLine.productId, {
          sortOrder: byProduct.size,
          productId: qLine.productId,
          description: qLine.description || qLine.product?.name || "Product",
          sku: qLine.sku ?? qLine.product?.sku ?? null,
          uom: qLine.uom ?? qLine.product?.unit ?? null,
          hsnSac: qLine.hsnSac ?? qLine.product?.hsnSac ?? null,
          orderedQty: qty,
        });
      }
    }

    return Array.from(byProduct.values());
  }

  async getFile(
    id: string,
    actor: JWTPayload,
  ): Promise<CustomerPoFilePayload> {
    const row = await this.ensureExists(id, actor);
    if (!row.filePath) {
      throw new AppError("No file attached to this customer PO", 404);
    }

    const absolutePath = resolveConfinedCustomerPoFilePath(row.filePath);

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
    uploadedFile?: { filePath: string; fileName: string },
  ): Promise<ICustomerPurchaseOrder> {
    let committed = false;
    try {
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
      await this.assertQuotationLinkValid(dto.quotationId, dto.customerId, actor);
    }

    const resolvedLines =
      dto.lines && dto.lines.length > 0
        ? await this.resolveAndValidatePoLines(dto.lines, actor)
        : dto.quotationId
          ? await this.seedLinesFromQuotation(dto.quotationId)
          : [];

    await assertPoNumberUnique(dto.poNumber);

    let row;
    try {
      row = await prisma.$transaction(async (tx) => {
        let invoiceTotalSnapshot: number | string | null = null;
        let payableAmountSnapshot: number | string | null = null;

        if (dto.quotationId) {
          const quote = await tx.quotation.findFirst({
            where: { id: dto.quotationId, isDeleted: false },
            select: { id: true, grandTotal: true },
          });
          if (quote) {
            invoiceTotalSnapshot = quote.grandTotal.toString();
            payableAmountSnapshot = quote.grandTotal.toString();
          }
        }

        const created = await tx.customerPurchaseOrder.create({
          data: {
            poNumber: dto.poNumber,
            customerId: dto.customerId,
            branchId,
            quotationId: dto.quotationId ?? null,
            buybackCredit: 0,
            invoiceTotalSnapshot,
            payableAmountSnapshot,
            receivedDate: dto.receivedDate,
            status: dto.quotationId
              ? CustomerPoStatus.LINKED
              : CustomerPoStatus.RECEIVED,
            filePath: uploadedFile?.filePath ?? null,
            fileName: uploadedFile?.fileName ?? null,
            notes: dto.notes ?? null,
            ...dualCreatorFields(actor),
            ...(resolvedLines.length > 0 && {
              lines: {
                create: resolvedLines,
              },
            }),
          },
          include: customerPoInclude,
        });

        return created;
      });
    } catch (err: any) {
      if (isUniquePoNumberError(err)) {
        throw new AppError(
          `Customer PO number "${dto.poNumber ?? "generated"}" already exists`,
          409,
        );
      }
      const target = String(err?.meta?.target ?? "");
      if (
        err?.code === "P2002" &&
        (target.includes("quotationId") || target.includes("rootQuotationId"))
      ) {
        throw new AppError(
          "A Customer PO for this quotation (or its revision family) already exists",
          409,
        );
      }
      if (isUniquePoNumberError(err)) {
        throw new AppError(
          `Customer PO number "${dto.poNumber}" already exists`,
          409,
        );
      }
      throw err;
    }
    committed = true;

    const actorType = resolveActorType(actor);
    void AuditService.log({
      action: AuditAction.CUSTOMER_PO_CREATED,
      entityType: "CustomerPurchaseOrder",
      entityId: row.id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: { poNumber: row.poNumber, branchId },
    }).catch((err) =>
      console.error("[audit] CUSTOMER_PO_CREATED failed:", err),
    );

    return mapCustomerPo(row);
    } catch (err) {
      if (!committed && uploadedFile?.filePath) {
        safeUnlinkCustomerPoFile(uploadedFile.filePath);
      }
      throw err;
    }
  }

  async update(
    id: string,
    dto: UpdateCustomerPoDtoType,
    actor: JWTPayload,
    uploadedFile?: { filePath: string; fileName: string },
  ): Promise<ICustomerPurchaseOrder> {
    if (uploadedFile && dto.removeFile === true) {
      safeUnlinkCustomerPoFile(uploadedFile.filePath);
      throw new AppError(
        "Cannot upload a new file and remove the existing file at the same time",
        400,
      );
    }
    if (!uploadedFile && Object.keys(dto).length === 0) {
      throw new AppError("At least one field must be provided", 400);
    }

    let committed = false;
    try {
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

    const nextCustomerId = dto.customerId ?? existing.customerId;
    const customerChanged = nextCustomerId !== existing.customerId;
    const nextQuotationId =
      dto.quotationId !== undefined
        ? dto.quotationId
        : customerChanged
          ? null
          : existing.quotationId;
    const quotationChanged = nextQuotationId !== existing.quotationId;

    if (nextQuotationId && quotationChanged) {
      await this.assertQuotationLinkValid(nextQuotationId, nextCustomerId, actor);
    } else if (nextQuotationId && customerChanged) {
      const quotation = await prisma.quotation.findFirst({
        where: { id: nextQuotationId, isDeleted: false },
        select: { id: true, customerId: true },
      });
      if (!quotation) throw new AppError("Quotation not found", 404);
      if (quotation.customerId !== nextCustomerId) {
        throw new AppError(
          "Selected quotation does not belong to this customer",
          400,
        );
      }
    }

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

    const existingLines = existing.lines ?? [];
    let nextLinesToWrite:
      | Array<{
          sortOrder: number;
          productId: string;
          description: string;
          sku: string | null;
          uom: string | null;
          hsnSac: string | null;
          orderedQty: number;
        }>
      | undefined;

    if (dto.lines !== undefined) {
      nextLinesToWrite = await this.resolveAndValidatePoLines(dto.lines, actor);
    } else if (
      quotationChanged &&
      nextQuotationId &&
      existingLines.length === 0
    ) {
      nextLinesToWrite = await this.seedLinesFromQuotation(nextQuotationId);
    }

    if (dto.poNumber !== undefined) {
      await assertPoNumberUnique(dto.poNumber, id);
    }

    const branchChanged = Boolean(dto.branchId && dto.branchId !== existing.branchId);

    const { row, previousFilePath } = await (async () => {
      try {
        return await prisma.$transaction(async (tx) => {
      await lockCustomerPoHeaderInTx(tx, id);
      const lockedHeader = await tx.customerPurchaseOrder.findUnique({
        where: { id },
        select: { filePath: true },
      });
      if (branchChanged) {
        await assertNoLinkedDeliveryChallansInTx(
          tx,
          id,
          "Cannot change branch on a Customer PO that is linked to a Delivery Challan",
        );
      }

      if (
        customerChanged ||
        dto.poNumber !== undefined ||
        dto.receivedDate !== undefined
      ) {
        await syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
          customerPoId: id,
          customerChanged,
          previousCustomerId: existing.customerId,
          nextCustomerId,
          poNumber: dto.poNumber,
          receivedDate: dto.receivedDate,
        });
      }

      if (nextLinesToWrite !== undefined) {
        await applyCustomerPoLineUpdatesInTx(tx, id, nextLinesToWrite);
      }

      let snapshotPatch: {
        invoiceTotalSnapshot?: string | null;
        payableAmountSnapshot?: string | null;
      } = {};

      if (quotationChanged) {
        if (!nextQuotationId) {
          snapshotPatch = {
            invoiceTotalSnapshot: null,
            payableAmountSnapshot: null,
          };
        } else {
          const quote = await tx.quotation.findFirst({
            where: { id: nextQuotationId, isDeleted: false },
            select: { id: true, grandTotal: true },
          });
          snapshotPatch = {
            invoiceTotalSnapshot: quote ? quote.grandTotal.toString() : null,
            payableAmountSnapshot: quote ? quote.grandTotal.toString() : null,
          };
        }
      }

      const updated = await tx.customerPurchaseOrder.update({
        where: { id },
        data: {
          ...(dto.poNumber !== undefined && { poNumber: dto.poNumber }),
          ...(dto.customerId && { customerId: dto.customerId }),
          ...(dto.branchId && { branchId: dto.branchId }),
          ...(quotationChanged && { quotationId: nextQuotationId }),
          ...snapshotPatch,
          ...(dto.receivedDate && { receivedDate: dto.receivedDate }),
          status: nextStatus,
          ...(uploadedFile
            ? {
                filePath: uploadedFile.filePath,
                fileName: uploadedFile.fileName,
              }
            : dto.removeFile
              ? { filePath: null, fileName: null }
              : {}),
          ...(dto.notes !== undefined && { notes: dto.notes }),
        },
        include: customerPoInclude,
      });

      return { row: updated, previousFilePath: lockedHeader?.filePath ?? null };
        });
      } catch (err: any) {
        const target = String(err?.meta?.target ?? "");
        if (
          err?.code === "P2002" &&
          (target.includes("quotationId") || target.includes("rootQuotationId"))
        ) {
          throw new AppError(
            "A Customer PO for this quotation already exists",
            409,
          );
        }
        if (dto.poNumber !== undefined && isUniquePoNumberError(err)) {
          throw new AppError(
            `Customer PO number "${dto.poNumber}" already exists`,
            409,
          );
        }
        throw err;
      }
    })();
    committed = true;

    if (
      (uploadedFile || dto.removeFile) &&
      previousFilePath &&
      previousFilePath !== row.filePath
    ) {
      safeUnlinkCustomerPoFile(previousFilePath);
    }

    const attachmentAction = uploadedFile
      ? previousFilePath
        ? "REPLACED"
        : "UPLOADED"
      : dto.removeFile && previousFilePath
        ? "REMOVED"
        : undefined;

    const actorType = resolveActorType(actor);
    void AuditService.log({
      action: AuditAction.CUSTOMER_PO_UPDATED,
      entityType: "CustomerPurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: {
        changes: Object.keys(dto),
        poNumber: existing.poNumber,
        ...(attachmentAction ? { attachmentAction } : {}),
      },
    }).catch((err) =>
      console.error("[audit] CUSTOMER_PO_UPDATED failed:", err),
    );

    return mapCustomerPo(row);
    } catch (err) {
      if (!committed && uploadedFile?.filePath) {
        safeUnlinkCustomerPoFile(uploadedFile.filePath);
      }
      throw err;
    }
  }

  async revise(
    id: string,
    dto: ReviseCustomerPoDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ICustomerPurchaseOrder> {
    const existing = await prisma.customerPurchaseOrder.findFirst({
      where: { id, isDeleted: false },
      include: {
        lines: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!existing) {
      throw new AppError("Customer PO not found", 404);
    }

    await assertUserCanAccessBranch(actor, existing.branchId);
    await assertActorCanAccessCustomer(actor, existing.customerId);

    const targetQuotationId =
      dto.quotationId !== undefined ? dto.quotationId : existing.quotationId;

    if (targetQuotationId) {
      await this.assertQuotationLinkValid(
        targetQuotationId,
        existing.customerId,
        actor,
      );
    }

    let revised;
    try {
      revised = await prisma.$transaction(async (tx) => {
        await lockCustomerPoHeaderInTx(tx, id);

        const lockedPredecessor = await tx.customerPurchaseOrder.findFirst({
          where: { id, isDeleted: false },
          include: {
            lines: { orderBy: { createdAt: "asc" } },
          },
        });
        if (!lockedPredecessor) {
          throw new AppError("Customer PO not found", 404);
        }
        const existingChildRevision = await tx.customerPurchaseOrder.findFirst({
          where: { revisedFromId: id, isDeleted: false },
          select: { id: true },
        });
        if (
          lockedPredecessor.status === CustomerPoStatus.ARCHIVED ||
          existingChildRevision
        ) {
          throw new AppError(
            "Customer PO has already been archived or revised",
            409,
          );
        }

        let nextPoNumber: string;
        if (dto.poNumber !== undefined) {
          const conflictingPo = await tx.customerPurchaseOrder.findFirst({
            where: { poNumber: dto.poNumber, isDeleted: false },
            select: { id: true },
          });
          if (conflictingPo) {
            throw new AppError(
              `Customer PO number "${dto.poNumber}" already exists`,
              409,
            );
          }
          nextPoNumber = dto.poNumber;
        } else {
          const basePoNumber = lockedPredecessor.poNumber.replace(
            /-REV-\d+$/i,
            "",
          );
          let rev = 1;
          while (true) {
            const candidate = `${basePoNumber}-REV-${rev}`;
            const collision = await tx.customerPurchaseOrder.findFirst({
              where: { poNumber: candidate, isDeleted: false },
              select: { id: true },
            });
            if (!collision) {
              nextPoNumber = candidate;
              break;
            }
            rev += 1;
          }
        }

        let invoiceTotalSnapshot: string | null = null;
        let payableAmountSnapshot: string | null = null;

        if (targetQuotationId) {
          const quote = await tx.quotation.findFirst({
            where: { id: targetQuotationId, isDeleted: false },
            select: {
              id: true,
              grandTotal: true,
            },
          });
          if (quote) {
            invoiceTotalSnapshot = quote.grandTotal.toString();
            payableAmountSnapshot = quote.grandTotal.toString();
          }
        }

        await tx.customerPurchaseOrder.update({
          where: { id },
          data: { status: CustomerPoStatus.ARCHIVED },
        });

        const created = await tx.customerPurchaseOrder.create({
          data: {
            poNumber: nextPoNumber,
            customerId: lockedPredecessor.customerId,
            branchId: lockedPredecessor.branchId,
            quotationId: targetQuotationId ?? null,
            buybackCredit: 0,
            invoiceTotalSnapshot,
            payableAmountSnapshot,
            revisedFromId: lockedPredecessor.id,
            receivedDate: lockedPredecessor.receivedDate,
            status: targetQuotationId
              ? CustomerPoStatus.LINKED
              : CustomerPoStatus.RECEIVED,
            filePath: lockedPredecessor.filePath,
            fileName: lockedPredecessor.fileName,
            notes: dto.notes !== undefined ? dto.notes : lockedPredecessor.notes,
            ...dualCreatorFields(actor),
            ...(lockedPredecessor.lines.length > 0 && {
              lines: {
                create: lockedPredecessor.lines.map((line) => ({
                  productId: line.productId,
                  description: line.description,
                  sku: line.sku,
                  uom: line.uom,
                  hsnSac: line.hsnSac,
                  orderedQty: line.orderedQty,
                })),
              },
            }),
          },
          include: customerPoInclude,
        });

        await tx.auditLog.create({
          data: {
            ...auditPerformerFields(actor, resolveActorType(actor)),
            action: AuditAction.CUSTOMER_PO_UPDATED,
            entityType: "CustomerPurchaseOrder",
            entityId: created.id,
            detail: {
              event: "CUSTOMER_PO_REVISED",
              revisedFromId: existing.id,
              quotationId: targetQuotationId ?? null,
            },
            ipAddress: ip ?? null,
          } as any,
        });

        return created;
      });
    } catch (err: any) {
      if (isUniquePoNumberError(err)) {
        throw new AppError(
          `Customer PO number "${dto.poNumber ?? "generated"}" already exists`,
          409,
        );
      }
      const target = String(err?.meta?.target ?? "");
      if (
        err?.code === "P2002" &&
        (target.includes("quotationId") || target.includes("rootQuotationId"))
      ) {
        throw new AppError(
          "A Customer PO for this quotation (or its revision family) already exists",
          409,
        );
      }
      throw err;
    }

    return mapCustomerPo(revised);
  }

  async softDelete(
    id: string,
    actor: JWTPayload,
  ): Promise<ICustomerPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);

    await prisma.$transaction(async (tx) => {
      await lockCustomerPoHeaderInTx(tx, id);
      await assertNoLinkedDeliveryChallansInTx(
        tx,
        id,
        "Cannot delete a Customer PO that is linked to a Delivery Challan",
      );
      await tx.customerPurchaseOrder.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
      });
    });

    const actorType = resolveActorType(actor);
    void AuditService.log({
      action: AuditAction.CUSTOMER_PO_DELETED,
      entityType: "CustomerPurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: { poNumber: existing.poNumber },
    }).catch((err) =>
      console.error("[audit] CUSTOMER_PO_DELETED failed:", err),
    );

    return existing;
  }

  private async assertQuotationLinkValid(
    quotationId: string,
    targetCustomerId: string,
    actor: JWTPayload,
  ): Promise<void> {
    const quotation = await prisma.quotation.findFirst({
      where: { id: quotationId, isDeleted: false },
      select: {
        id: true,
        customerId: true,
        branchId: true,
        createdByTechId: true,
      },
    });
    if (!quotation) throw new AppError("Quotation not found", 404);

    let canAccessBranch = false;
    if (quotation.branchId) {
      try {
        await assertUserCanAccessBranch(actor, quotation.branchId);
        canAccessBranch = true;
      } catch (err) {
        if (!(err instanceof AppError) || err.statusCode !== 403) {
          throw err;
        }
      }
    }

    validateQuotationLinkAccess(
      quotation,
      targetCustomerId,
      actor,
      canAccessBranch,
    );
  }

  async getDeliveryChallanPrefill(
    id: string,
    actor: JWTPayload,
    excludeDcId?: string,
  ): Promise<ICustomerPoDeliveryChallanPrefill> {
    const row = await prisma.customerPurchaseOrder.findFirst({
      where: { id, isDeleted: false },
      select: {
        id: true,
        poNumber: true,
        receivedDate: true,
        branchId: true,
        customerId: true,
        quotationId: true,
        customer: {
          select: {
            companyName: true,
            address: true,
            city: true,
            pocName: true,
            pocPhone: true,
            secondaryPocName: true,
            secondaryPocPhone: true,
            gstNumber: true,
          },
        },
        quotation: {
          select: {
            id: true,
            quoteNo: true,
            isDeleted: true,
          },
        },
        lines: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            productId: true,
            description: true,
            sku: true,
            hsnSac: true,
            uom: true,
            orderedQty: true,
            product: {
              select: {
                name: true,
                sku: true,
                requireSerialNumbers: true,
              },
            },
          },
        },
      },
    });

    if (!row) throw new AppError("Customer PO not found", 404);
    await assertUserCanAccessBranch(actor, row.branchId);

    if (excludeDcId) {
      const excludedDc = await prisma.deliveryChallan.findFirst({
        where: {
          id: excludeDcId,
          customerPoId: row.id,
          isDeleted: false,
          status: DeliveryChallanStatus.DRAFT,
        },
        select: { id: true, customerId: true, branchId: true },
      });
      if (!excludedDc || excludedDc.customerId !== row.customerId) {
        throw new AppError(
          "Invalid excludeDcId: must reference a non-deleted draft Delivery Challan matching this Customer PO",
          400,
        );
      }
      await assertUserCanAccessBranch(actor, excludedDc.branchId);
    }

    const lineIds = row.lines.map((l) => l.id);
    const [dispatchedMap, draftReservedMap] = await Promise.all([
      this.getDispatchedQtyByPoLineIds(row.id, lineIds),
      this.getDraftReservedQtyByPoLineIds(row.id, lineIds, excludeDcId),
    ]);
    return mapCustomerPoToDcPrefill({
      ...row,
      lines: row.lines.map((l) => ({
        ...l,
        dispatchedQty: dispatchedMap.get(l.id) ?? 0,
        draftReservedQty: draftReservedMap.get(l.id) ?? 0,
      })),
    });
  }

  private async getDraftReservedQtyByPoLineIds(
    customerPoId: string,
    lineIds: string[],
    excludeDcId?: string,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (lineIds.length === 0) return result;
    const grouped = await prisma.deliveryChallanLineItem.groupBy({
      by: ["customerPoLineId"],
      where: {
        customerPoLineId: { in: lineIds },
        deliveryChallan: {
          isDeleted: false,
          status: DeliveryChallanStatus.DRAFT,
          customerPoId,
          ...(excludeDcId ? { id: { not: excludeDcId } } : {}),
        },
      },
      _sum: { quantity: true },
    });
    for (const row of grouped) {
      if (row.customerPoLineId) {
        result.set(row.customerPoLineId, Number(row._sum.quantity ?? 0));
      }
    }
    return result;
  }

  async listDeliveryChallanSelectable(
    actor: JWTPayload,
    query: {
      branchId?: string;
      includePoId?: string;
      excludeDcId?: string;
      search?: string;
      limit?: number;
    },
  ): Promise<DcSelectableCustomerPoItem[]> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const search = query.search?.trim();
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const scanTake = Math.min(limit * 5, 500);
    const selectableSelect = {
      id: true,
      poNumber: true,
      receivedDate: true,
      branchId: true,
      customerId: true,
      customer: {
        select: { companyName: true },
      },
      lines: {
        select: { id: true, orderedQty: true },
      },
    } as const;

    const rows = await prisma.customerPurchaseOrder.findMany({
      where: {
        isDeleted: false,
        ...branchFilter,
        ...(search
          ? {
              OR: [
                { poNumber: { contains: search, mode: "insensitive" } },
                {
                  customer: {
                    companyName: { contains: search, mode: "insensitive" },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ receivedDate: "desc" }, { createdAt: "desc" }],
      take: scanTake,
      select: selectableSelect,
    });

    if (
      query.includePoId &&
      !rows.some((row) => row.id === query.includePoId)
    ) {
      const includedRow = await prisma.customerPurchaseOrder.findFirst({
        where: {
          id: query.includePoId,
          isDeleted: false,
          ...branchFilter,
        },
        select: selectableSelect,
      });
      if (includedRow) {
        rows.unshift(includedRow);
      }
    }

    const lineIds = rows.flatMap((po) => po.lines.map((l) => l.id));
    const dispatchedByLineId = new Map<string, number>();
    const draftReservedByLineId = new Map<string, number>();

    if (lineIds.length > 0) {
      const [dispatchedGrouped, draftGrouped] = await Promise.all([
        prisma.deliveryChallanLineItem.groupBy({
          by: ["customerPoLineId"],
          where: {
            customerPoLineId: { in: lineIds },
            deliveryChallan: {
              isDeleted: false,
              status: DeliveryChallanStatus.DISPATCHED,
            },
          },
          _sum: { quantity: true },
        }),
        prisma.deliveryChallanLineItem.groupBy({
          by: ["customerPoLineId"],
          where: {
            customerPoLineId: { in: lineIds },
            deliveryChallan: {
              isDeleted: false,
              status: DeliveryChallanStatus.DRAFT,
              ...(query.excludeDcId ? { id: { not: query.excludeDcId } } : {}),
            },
          },
          _sum: { quantity: true },
        }),
      ]);

      for (const row of dispatchedGrouped) {
        if (row.customerPoLineId) {
          dispatchedByLineId.set(
            row.customerPoLineId,
            Number(row._sum.quantity ?? 0),
          );
        }
      }
      for (const row of draftGrouped) {
        if (row.customerPoLineId) {
          draftReservedByLineId.set(
            row.customerPoLineId,
            Number(row._sum.quantity ?? 0),
          );
        }
      }
    }

    const items = buildDcSelectableCustomerPos(
      rows,
      dispatchedByLineId,
      draftReservedByLineId,
      query.includePoId,
    );
    if (query.includePoId) {
      const includedIndex = items.findIndex(
        (item) => item.id === query.includePoId,
      );
      if (includedIndex > 0) {
        const [includedItem] = items.splice(includedIndex, 1);
        items.unshift(includedItem);
      }
    }
    return items.slice(0, limit);
  }
}

export type DcSelectablePoFulfillmentStatus =
  | "Not dispatched"
  | "Partial"
  | "Fully dispatched";

export function classifyPoFulfillmentStatus(input: {
  orderedQty: number;
  dispatchedQty: number;
  remainingQty: number;
}): DcSelectablePoFulfillmentStatus {
  if (input.orderedQty <= 0) return "Not dispatched";
  if (input.dispatchedQty >= input.orderedQty) return "Fully dispatched";
  if (input.dispatchedQty > 0) return "Partial";
  return "Not dispatched";
}

export interface DcSelectableCustomerPoItem {
  id: string;
  poNumber: string;
  receivedDate: Date;
  branchId: string;
  customerId: string;
  customerName: string;
  orderedQty: number;
  dispatchedQty: number;
  draftReservedQty: number;
  remainingQty: number;
  fulfillmentStatus: DcSelectablePoFulfillmentStatus;
}

export function buildDcSelectableCustomerPos(
  rows: Array<{
    id: string;
    poNumber: string;
    receivedDate: Date;
    branchId: string;
    customerId: string;
    customer: { companyName: string };
    lines: Array<{ id: string; orderedQty: unknown }>;
  }>,
  dispatchedByLineId: Map<string, number>,
  draftReservedByLineId: Map<string, number>,
  includePoId?: string,
): DcSelectableCustomerPoItem[] {
  const items: DcSelectableCustomerPoItem[] = [];
  for (const po of rows) {
    let orderedQty = 0;
    let dispatchedQty = 0;
    let draftReservedQty = 0;
    for (const line of po.lines) {
      orderedQty += Number(line.orderedQty ?? 0);
      dispatchedQty += dispatchedByLineId.get(line.id) ?? 0;
      draftReservedQty += draftReservedByLineId.get(line.id) ?? 0;
    }
    const remainingQty = Math.max(0, orderedQty - dispatchedQty - draftReservedQty);
    if (remainingQty <= 0 && po.id !== includePoId) {
      continue;
    }
    items.push({
      id: po.id,
      poNumber: po.poNumber,
      receivedDate: po.receivedDate,
      branchId: po.branchId,
      customerId: po.customerId,
      customerName: po.customer.companyName,
      orderedQty,
      dispatchedQty,
      draftReservedQty,
      remainingQty,
      fulfillmentStatus: classifyPoFulfillmentStatus({
        orderedQty,
        dispatchedQty,
        remainingQty,
      }),
    });
  }
  return items;
}

export default new CustomerPoService();
