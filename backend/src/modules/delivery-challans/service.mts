import {
  AppModule,
  ActorType,
  AuditAction,
  DeliveryChallanSignatoryMode,
  DeliveryChallanStatus,
  InventoryMovementType,
  Prisma,
} from "@prisma/client.ts";
import {
  hasModulePermission,
  loadPermissionsForActor,
  TECH_ALLOWED_MODULES,
} from "@/lib/module-permissions.mts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertActorCanAccessCustomer,
  assertUserCanAccessBranch,
  resolveBranchFilter,
  resolveCreateBranchId,
} from "@/lib/branch-scope.mts";
import AuditService from "@/utils/audit.service.mts";
import {
  bumpDeliveryChallanCounterIfNeeded,
  generateDeliveryChallanNo,
  lockDeliveryChallanCounter,
  peekNextDeliveryChallanNo,
} from "@/utils/generateEntityNo.mts";
import { validateAndApplyProductSnapshots } from "../inventory/product-validate.mts";
import quotationSettingsService from "../quotations/settings.service.mts";
import { settingsToOrgRecord } from "../quotations/quotation-letter-common.mts";
import { dualCreatorFields } from "@/utils/actor-creator.mts";
import deliveryChallanRepository, {
  deliveryChallanInclude,
  mapDeliveryChallan,
} from "./repository.mts";
import type {
  IDeliveryChallan,
  PaginatedDeliveryChallans,
} from "./interface.mts";
import {
  CreateDeliveryChallanDtoType,
  DEFAULT_DC_ACKNOWLEDGMENT,
  DeliveryChallanListQueryDtoType,
  UpdateDeliveryChallanDtoType,
  UpdateDeliveryChallanSettingsDtoType,
  DispatchDeliveryChallanDtoType,
} from "./dto.mts";
import {
  deleteStoredSignatory,
  resolveSignatoryAbsolutePath,
} from "./signatory-upload.mts";
import {
  generateDeliveryChallanPdf,
  deliveryChallanPdfFilename,
} from "./pdf/generateDeliveryChallanPDF.mts";
import { buildCourierTrackingLink } from "./tracking-link.mts";
import {
  deleteStoredPod,
  deleteStoredPods,
  MAX_POD_DOCUMENTS,
  resolvePodAbsolutePath,
  type PodUploadFile,
} from "./pod-upload.mts";

type LineInput = CreateDeliveryChallanDtoType["lineItems"][number];

function hasInventoryLinkedSerials(lines: LineInput[]) {
  return lines.some((line) =>
    (line.serials ?? []).some((serial) => Boolean(serial.inventorySerialId)),
  );
}

async function assertCanUseInventorySerials(actor: JWTPayload) {
  if (
    actor.role === "TECHNICIAN" &&
    !TECH_ALLOWED_MODULES.has(AppModule.INVENTORY)
  ) {
    throw new AppError("Forbidden: technicians cannot access Inventory", 403);
  }
  const permissions = await loadPermissionsForActor(actor);
  if (!hasModulePermission(permissions, AppModule.INVENTORY, "create")) {
    throw new AppError(
      "Forbidden: inventory serials require create permission on Inventory",
      403,
    );
  }
}

async function assertCanUseCustomerPo(actor: JWTPayload) {
  if (
    actor.role === "TECHNICIAN" &&
    !TECH_ALLOWED_MODULES.has(AppModule.CUSTOMER_POS)
  ) {
    throw new AppError("Forbidden: technicians cannot access Customer POs", 403);
  }
  const permissions = await loadPermissionsForActor(actor);
  if (!hasModulePermission(permissions, AppModule.CUSTOMER_POS, "view")) {
    throw new AppError(
      "Forbidden: linking or using a Customer PO requires view permission on Customer POs",
      403,
    );
  }
}

async function lockDeliveryChallanForMutation(
  tx: Prisma.TransactionClient,
  id: string,
) {
  await tx.$queryRaw`SELECT id FROM "delivery_challans" WHERE id = ${id} FOR UPDATE`;
  const row = await tx.deliveryChallan.findFirst({
    where: { id, isDeleted: false },
    include: deliveryChallanInclude,
  });
  if (!row) throw new AppError("Delivery challan not found", 404);
  return row;
}

function auditActorFields(actor: JWTPayload) {
  const isTech = actor.role === "TECHNICIAN";
  return {
    actorName: actor.name,
    actorType: isTech ? ActorType.TECHNICIAN : ActorType.USER,
    ...(isTech
      ? { performedByTechnicianId: actor.id }
      : { performedByUserId: actor.id }),
  };
}

export interface DcCustomerShippingFallback {
  companyName?: string | null;
  pocName?: string | null;
  pocPhone?: string | null;
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  address?: string | null;
  city?: string | null;
  gstNumber?: string | null;
}

export function resolveCustomerContactPhone(
  customer?: DcCustomerShippingFallback | null,
): string | null {
  if (!customer) return null;
  const primary = String(customer.pocPhone ?? "").trim();
  if (primary) return primary;
  if (!String(customer.secondaryPocName ?? "").trim()) {
    const secondary = String(customer.secondaryPocPhone ?? "").trim();
    if (secondary) return secondary;
  }
  return null;
}

export function shippingFromDto(
  dto: CreateDeliveryChallanDtoType | UpdateDeliveryChallanDtoType,
  mode: "create" | "update",
  customer?: DcCustomerShippingFallback | null,
) {
  const keys = [
    "shippingCompanyName",
    "shippingContactName",
    "shippingPhone",
    "shippingAddress",
    "shippingCity",
    "shippingState",
    "shippingPincode",
    "shippingGstNumber",
  ] as const;
  const fallbackByKey: Partial<Record<(typeof keys)[number], string | null>> =
    customer
      ? {
          shippingCompanyName: customer.companyName ?? null,
          shippingContactName: customer.pocName ?? null,
          shippingPhone: resolveCustomerContactPhone(customer),
          shippingAddress: customer.address ?? null,
          shippingCity: customer.city ?? null,
          shippingGstNumber: customer.gstNumber ?? null,
        }
      : {};
  const out: Record<string, string | null> = {};
  for (const key of keys) {
    if (mode === "create") {
      const val = dto[key];
      out[key] =
        val !== undefined && val !== null && String(val).trim() !== ""
          ? val
          : (fallbackByKey[key] ?? null);
    } else if (dto[key] !== undefined) {
      out[key] = dto[key] ?? null;
    }
  }
  return out;
}

async function assertUniqueDcNo(
  dcNo: string,
  branchId: string,
  excludeId?: string,
  tx?: Prisma.TransactionClient,
) {
  const existing = tx
    ? await tx.deliveryChallan.findFirst({
        where: {
          branchId,
          dcNo: { equals: dcNo, mode: "insensitive" },
          isDeleted: false,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true },
      })
    : await deliveryChallanRepository.findByDcNo(dcNo, branchId, excludeId);
  if (existing) {
    throw new AppError(
      "Delivery challan number already exists for this branch",
      409,
    );
  }
}

function isDcNoOnlyUpdate(dto: UpdateDeliveryChallanDtoType): boolean {
  const keys = Object.keys(dto).filter(
    (key) => dto[key as keyof UpdateDeliveryChallanDtoType] !== undefined,
  );
  return keys.length === 1 && keys[0] === "dcNo" && Boolean(dto.dcNo?.trim());
}

async function prepareLines(lines: LineInput[], branchId: string) {
  const snapshotted = await validateAndApplyProductSnapshots(
    lines,
    "enquiry",
  );
  const inventorySerialIds = snapshotted.flatMap((line) =>
    (line.serials ?? [])
      .map((serial) => serial.inventorySerialId)
      .filter((id): id is string => Boolean(id)),
  );

  if (new Set(inventorySerialIds).size !== inventorySerialIds.length) {
    throw new AppError(
      "Duplicate inventory serial numbers are not allowed on the challan",
      400,
    );
  }

  const inventorySerialRows = inventorySerialIds.length
    ? await prisma.inventoryItemSerial.findMany({
        where: { id: { in: inventorySerialIds }, deletedAt: null },
        select: {
          id: true,
          productId: true,
          branchId: true,
          serialNumber: true,
          status: true,
        },
      })
    : [];
  const inventorySerialById = new Map(
    inventorySerialRows.map((serial) => [serial.id, serial]),
  );

  for (const line of snapshotted) {
    const serials = line.serials ?? [];
    for (const serial of serials) {
      if (!serial.inventorySerialId) continue;
      const inventorySerial = inventorySerialById.get(serial.inventorySerialId);
      if (!inventorySerial) {
        throw new AppError("One or more inventory serials were not found", 400);
      }
      if (line.productId && inventorySerial.productId !== line.productId) {
        throw new AppError(
          `Serial ${inventorySerial.serialNumber} does not belong to the selected product`,
          400,
        );
      }
      if (inventorySerial.branchId !== branchId) {
        throw new AppError(
          `Serial ${inventorySerial.serialNumber} belongs to another branch`,
          403,
        );
      }
      if (inventorySerial.status !== "IN_STOCK") {
        throw new AppError(
          `Serial ${inventorySerial.serialNumber} is not in stock`,
          422,
        );
      }
      serial.serialNumber = inventorySerial.serialNumber;
    }
    const serialNumbers = serials.map((s) => s.serialNumber.trim().toLowerCase());
    if (new Set(serialNumbers).size !== serialNumbers.length) {
      throw new AppError(
        "Duplicate serial numbers on the same line are not allowed",
        400,
      );
    }
  }

  return snapshotted;
}

function lineCreates(lines: LineInput[]) {
  return lines.map((line, index) => ({
    sortOrder: line.sortOrder ?? index,
    description: line.description,
    sku: line.sku ?? null,
    uom: line.uom ?? null,
    hsnSac: line.hsnSac ?? null,
    quantity: line.quantity,
    unitPrice: line.unitPrice ?? null,
    remark: line.remark,
    remarkOther: line.remark === "OTHERS" ? (line.remarkOther ?? null) : null,
    productId: line.productId ?? null,
    customerPoLineId: line.customerPoLineId ?? null,
    serials: {
      create: (line.serials ?? []).map((s) => ({
        inventorySerialId: s.inventorySerialId ?? null,
        serialNumber: s.serialNumber.trim(),
      })),
    },
  }));
}

export async function validateCustomerPoFulfillment(
  db: Pick<
    typeof prisma,
    "customerPurchaseOrder" | "customerPurchaseOrderLine" | "deliveryChallanLineItem"
  > & { $queryRaw?: typeof prisma.$queryRaw },
  params: {
    customerPoId: string;
    customerId: string;
    branchId: string;
    lines: Array<{
      customerPoLineId?: string | null;
      productId?: string | null;
      quantity: number;
    }>;
    excludeDcId?: string;
    lockPoLines?: boolean;
    actor?: JWTPayload;
  },
) {
  if (params.actor) {
    await assertCanUseCustomerPo(params.actor);
  }

  if (params.lockPoLines && db.$queryRaw) {
    await db.$queryRaw`SELECT id FROM "customer_purchase_orders" WHERE id = ${params.customerPoId} AND "isDeleted" = false FOR UPDATE`;
  }

  const po = await db.customerPurchaseOrder.findFirst({
    where: { id: params.customerPoId, isDeleted: false },
    select: { id: true, customerId: true, branchId: true },
  });
  if (!po) {
    throw new AppError("Customer PO not found", 404);
  }
  if (params.actor) {
    await assertUserCanAccessBranch(params.actor, po.branchId);
  }
  if (po.customerId !== params.customerId) {
    throw new AppError(
      "Customer PO does not match the selected customer",
      400,
    );
  }

  const poLines =
    params.lockPoLines && db.$queryRaw
      ? await db.$queryRaw<
          Array<{
            id: string;
            productId: string;
            orderedQty: unknown;
            description: string;
          }>
        >`SELECT id, "productId", "orderedQty", description FROM "customer_purchase_order_lines" WHERE "customerPoId" = ${params.customerPoId} FOR UPDATE`
      : await db.customerPurchaseOrderLine.findMany({
          where: { customerPoId: params.customerPoId },
          select: {
            id: true,
            productId: true,
            orderedQty: true,
            description: true,
          },
        });

  const poLineMap = new Map(poLines.map((l) => [l.id, l]));
  const seenPoLineIds = new Set<string>();

  for (const line of params.lines) {
    if (!line.customerPoLineId) {
      throw new AppError(
        "All line items must reference a Customer PO product line when linked to a Customer PO",
        400,
      );
    }
    if (seenPoLineIds.has(line.customerPoLineId)) {
      throw new AppError(
        "Duplicate Customer PO product line in delivery challan",
        400,
      );
    }
    seenPoLineIds.add(line.customerPoLineId);

    const poLine = poLineMap.get(line.customerPoLineId);
    if (!poLine) {
      throw new AppError(
        "Line item does not belong to the selected Customer PO",
        400,
      );
    }
    if (!line.productId || line.productId !== poLine.productId) {
      throw new AppError(
        "Line item product does not match the Customer PO line product",
        400,
      );
    }
  }

  const poLineIds = Array.from(seenPoLineIds);
  if (poLineIds.length === 0) return;

  const grouped = await db.deliveryChallanLineItem.groupBy({
    by: ["customerPoLineId"],
    where: {
      customerPoLineId: { in: poLineIds },
      deliveryChallan: {
        isDeleted: false,
        status: {
          in: [DeliveryChallanStatus.DRAFT, DeliveryChallanStatus.DISPATCHED],
        },
        customerPoId: params.customerPoId,
        ...(params.excludeDcId ? { id: { not: params.excludeDcId } } : {}),
      },
    },
    _sum: { quantity: true },
  });

  const reservedMap = new Map<string, number>();
  for (const row of grouped) {
    if (row.customerPoLineId) {
      reservedMap.set(row.customerPoLineId, Number(row._sum.quantity ?? 0));
    }
  }

  for (const line of params.lines) {
    const poLine = poLineMap.get(line.customerPoLineId!)!;
    const orderedQty = Number(poLine.orderedQty) || 0;
    const alreadyReserved = reservedMap.get(poLine.id) ?? 0;
    if (alreadyReserved + Number(line.quantity) > orderedQty + 1e-6) {
      throw new AppError(
        `Quantity for "${poLine.description}" exceeds remaining Customer PO quantity (ordered: ${orderedQty}, reserved: ${alreadyReserved}, requested: ${line.quantity})`,
        400,
      );
    }
  }
}

async function validateRequiredSerialsForDispatch(
  db: Pick<typeof prisma, "product">,
  lineItems: Array<{
    productId: string | null;
    description: string;
    quantity: unknown;
    serials?: Array<{ id: string }>;
  }>,
) {
  const productIds = Array.from(
    new Set(
      lineItems
        .map((l) => l.productId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  if (productIds.length === 0) return;

  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, requireSerialNumbers: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  for (const line of lineItems) {
    if (!line.productId) continue;
    const product = productMap.get(line.productId);
    if (!product || !product.requireSerialNumbers) continue;
    const qty = Number(line.quantity) || 0;
    const serialCount = line.serials?.length ?? 0;
    if (serialCount !== qty) {
      throw new AppError(
        `Product "${product.name}" requires ${qty} serial number(s), but ${serialCount} provided`,
        400,
      );
    }
  }
}

type TxClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

type PreparedLines = Awaited<ReturnType<typeof prepareLines>>;

export async function runCreateDeliveryChallanTx(
  tx: TxClient,
  params: {
    dto: CreateDeliveryChallanDtoType;
    branchId: string;
    lines: PreparedLines;
    signatoryName: string | null;
    signatoryMode: DeliveryChallanSignatoryMode;
    actor: JWTPayload;
  },
  deps?: {
    validatePoFulfillment?: typeof validateCustomerPoFulfillment;
  },
) {
  const { dto, branchId, lines, signatoryName, signatoryMode, actor } = params;
  const validatePo = deps?.validatePoFulfillment ?? validateCustomerPoFulfillment;

  if (dto.customerPoId) {
    await validatePo(tx, {
      customerPoId: dto.customerPoId,
      customerId: dto.customerId,
      branchId,
      lines: lines.map((l) => ({
        customerPoLineId: l.customerPoLineId ?? null,
        productId: l.productId ?? null,
        quantity: Number(l.quantity),
      })),
      lockPoLines: true,
      actor,
    });
  } else if (lines.some((l) => Boolean(l.customerPoLineId))) {
    throw new AppError(
      "Customer PO line references are not allowed when Delivery Challan is not linked to a Customer PO",
      400,
    );
  }

  const requestedDcNo = dto.dcNo?.trim();
  let dcNo: string;
  if (requestedDcNo) {
    await lockDeliveryChallanCounter(tx);
    const duplicate = await tx.deliveryChallan.findFirst({
      where: {
        branchId,
        dcNo: { equals: requestedDcNo, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(
        "Delivery challan number already exists for this branch",
        409,
      );
    }
    await bumpDeliveryChallanCounterIfNeeded(tx, branchId, requestedDcNo);
    dcNo = requestedDcNo;
  } else {
    dcNo = await generateDeliveryChallanNo(tx, branchId);
  }
  const needsCustomerFallback =
    !dto.shippingCompanyName ||
    !dto.shippingContactName ||
    !dto.shippingPhone ||
    !dto.shippingAddress ||
    !dto.shippingCity ||
    !dto.shippingGstNumber;
  const customerFallback =
    needsCustomerFallback && (tx.customer?.findFirst || tx.customer?.findUnique)
      ? tx.customer.findFirst
        ? await tx.customer.findFirst({
            where: { id: dto.customerId, isActive: true },
            select: {
              companyName: true,
              pocName: true,
              pocPhone: true,
              secondaryPocName: true,
              secondaryPocPhone: true,
              address: true,
              city: true,
              gstNumber: true,
            },
          })
        : await tx.customer.findUnique({
            where: { id: dto.customerId },
            select: {
              companyName: true,
              pocName: true,
              pocPhone: true,
              secondaryPocName: true,
              secondaryPocPhone: true,
              address: true,
              city: true,
              gstNumber: true,
            },
          })
      : null;
  if (
    needsCustomerFallback &&
    (typeof tx.customer?.findFirst === "function" ||
      typeof tx.customer?.findUnique === "function") &&
    !customerFallback
  ) {
    throw new AppError("Customer not found", 404);
  }
  return tx.deliveryChallan.create({
    data: {
      dcNo,
      branchId,
      customerId: dto.customerId,
      challanDate: dto.challanDate,
      customerPoId: dto.customerPoId ?? null,
      customerPoNumber: dto.customerPoNumber ?? null,
      customerPoDate: dto.customerPoDate ?? null,
      transportMode: dto.transportMode ?? null,
      addWarranty: dto.addWarranty ?? false,
      totalAmount: dto.totalAmount ?? null,
      notes: dto.notes ?? null,
      signatoryMode,
      signatoryName,
      ...dualCreatorFields(actor),
      ...shippingFromDto(dto, "create", customerFallback),
      lineItems: { create: lineCreates(lines) },
    },
    include: deliveryChallanInclude,
  });
}

async function lockCustomerPoHeadersInOrder(
  tx: { $queryRaw?: typeof prisma.$queryRaw },
  poIds: Array<string | null | undefined>,
): Promise<void> {
  if (!tx.$queryRaw) return;
  const uniqueSorted = Array.from(
    new Set(poIds.filter((id): id is string => Boolean(id))),
  ).sort();
  for (const poId of uniqueSorted) {
    await tx.$queryRaw`SELECT id FROM "customer_purchase_orders" WHERE id = ${poId} AND "isDeleted" = false FOR UPDATE`;
  }
}

export async function runUpdateDeliveryChallanTx(
  tx: TxClient,
  params: {
    id: string;
    dto: UpdateDeliveryChallanDtoType;
    branchId: string;
    lines: PreparedLines | null;
    actor?: JWTPayload;
  },
  deps?: {
    lockDc?: typeof lockDeliveryChallanForMutation;
    validatePoFulfillment?: typeof validateCustomerPoFulfillment;
  },
) {
  const { id, dto, branchId, lines, actor } = params;
  const lockDc = deps?.lockDc ?? lockDeliveryChallanForMutation;
  const validatePo = deps?.validatePoFulfillment ?? validateCustomerPoFulfillment;

  const preLockDc = tx.deliveryChallan?.findFirst
    ? await tx.deliveryChallan.findFirst({
        where: { id, isDeleted: false },
        select: { id: true, customerPoId: true },
      })
    : null;
  await lockCustomerPoHeadersInOrder(tx, [
    preLockDc?.customerPoId,
    dto.customerPoId,
  ]);

  const locked = await lockDc(tx, id);
  if (preLockDc && locked.customerPoId !== preLockDc.customerPoId) {
    throw new AppError(
      "Delivery challan PO link changed concurrently; please retry",
      409,
    );
  }
  if (locked.status !== DeliveryChallanStatus.DRAFT) {
    throw new AppError("Only draft delivery challans can be edited", 422);
  }

  const txEffectiveCustomerPoId =
    dto.customerPoId !== undefined ? dto.customerPoId : locked.customerPoId;
  const txEffectiveCustomerId = dto.customerId ?? locked.customerId;
  const txEffectiveLines = (lines ?? locked.lineItems ?? []).map((l) => ({
    customerPoLineId: l.customerPoLineId ?? null,
    productId: l.productId ?? null,
    quantity: Number(l.quantity),
  }));

  if (
    actor &&
    locked.customerPoId &&
    locked.customerPoId !== txEffectiveCustomerPoId
  ) {
    await assertCanUseCustomerPo(actor);
    const oldPo = await tx.customerPurchaseOrder.findFirst({
      where: { id: locked.customerPoId, isDeleted: false },
      select: { branchId: true },
    });
    if (oldPo) {
      await assertUserCanAccessBranch(actor, oldPo.branchId);
    }
  }

  if (txEffectiveCustomerPoId) {
    await validatePo(tx, {
      customerPoId: txEffectiveCustomerPoId,
      customerId: txEffectiveCustomerId,
      branchId,
      lines: txEffectiveLines,
      excludeDcId: id,
      lockPoLines: true,
      ...(actor !== undefined ? { actor } : {}),
    });
  } else if (txEffectiveLines.some((l) => Boolean(l.customerPoLineId))) {
    throw new AppError(
      "Customer PO line references are not allowed when Delivery Challan is not linked to a Customer PO",
      400,
    );
  }

  if (dto.dcNo || branchId !== locked.branchId) {
    await lockDeliveryChallanCounter(tx);
    await assertUniqueDcNo(dto.dcNo?.trim() || locked.dcNo, branchId, id, tx);
  }
  if (dto.dcNo) {
    await bumpDeliveryChallanCounterIfNeeded(tx, branchId, dto.dcNo);
  }
  if (lines) {
    await tx.deliveryChallanLineItem.deleteMany({
      where: { deliveryChallanId: id },
    });
  }
  return tx.deliveryChallan.update({
    where: { id },
    data: {
      ...(branchId !== locked.branchId ? { branchId } : {}),
      ...(dto.dcNo ? { dcNo: dto.dcNo.trim() } : {}),
      ...(dto.customerId ? { customerId: dto.customerId } : {}),
      ...(dto.challanDate ? { challanDate: dto.challanDate } : {}),
      ...(dto.customerPoId !== undefined
        ? { customerPoId: dto.customerPoId }
        : {}),
      ...(dto.customerPoNumber !== undefined
        ? { customerPoNumber: dto.customerPoNumber }
        : {}),
      ...(dto.customerPoDate !== undefined
        ? { customerPoDate: dto.customerPoDate }
        : {}),
      ...(dto.transportMode !== undefined
        ? { transportMode: dto.transportMode }
        : {}),
      ...(dto.addWarranty !== undefined
        ? { addWarranty: dto.addWarranty }
        : {}),
      ...(dto.totalAmount !== undefined
        ? { totalAmount: dto.totalAmount }
        : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      ...(dto.signatoryMode ? { signatoryMode: dto.signatoryMode } : {}),
      ...(dto.signatoryName !== undefined
        ? { signatoryName: dto.signatoryName }
        : {}),
      ...shippingFromDto(dto, "update"),
      ...(lines
        ? { lineItems: { create: lineCreates(lines) } }
        : {}),
    },
    include: deliveryChallanInclude,
  });
}

class DeliveryChallanService {
  private async ensureExists(
    id: string,
    actor?: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const row = await deliveryChallanRepository.findById(id);
    if (!row) throw new AppError("Delivery challan not found", 404);
    if (actor) await assertUserCanAccessBranch(actor, row.branchId);
    return row;
  }

  async peekNextDcNo(
    branchId: string | undefined,
    actor: JWTPayload,
  ): Promise<{ dcNo: string }> {
    const resolved = await resolveCreateBranchId(actor, branchId);
    await assertUserCanAccessBranch(actor, resolved);
    const dcNo = await prisma.$transaction((tx) =>
      peekNextDeliveryChallanNo(tx, resolved),
    );
    return { dcNo };
  }

  async list(
    query: DeliveryChallanListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedDeliveryChallans> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return deliveryChallanRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      customerId: query.customerId,
      branchId,
      podReminder: query.podReminder,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    return this.ensureExists(id, actor);
  }

  async create(
    dto: CreateDeliveryChallanDtoType,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const branchId = await resolveCreateBranchId(actor, dto.branchId);
    await assertActorCanAccessCustomer(actor, dto.customerId);

    if (hasInventoryLinkedSerials(dto.lineItems)) {
      await assertCanUseInventorySerials(actor);
    }
    const lines = await prepareLines(dto.lineItems, branchId);

    if (dto.customerPoId) {
      await validateCustomerPoFulfillment(prisma, {
        customerPoId: dto.customerPoId,
        customerId: dto.customerId,
        branchId,
        lines: lines.map((l) => ({
          customerPoLineId: l.customerPoLineId ?? null,
          productId: l.productId ?? null,
          quantity: Number(l.quantity),
        })),
        actor,
      });
    } else if (lines.some((l) => Boolean(l.customerPoLineId))) {
      throw new AppError(
        "Customer PO line references are not allowed when Delivery Challan is not linked to a Customer PO",
        400,
      );
    }
    const dcSettings = await this.getOrCreateSettings();
    const signatoryName = dcSettings.defaultSignatoryName ?? null;
    const signatoryMode = dcSettings.defaultSignatoryImagePath
      ? DeliveryChallanSignatoryMode.IMAGE
      : DeliveryChallanSignatoryMode.EMPTY;

    const created = await prisma.$transaction((tx) =>
      runCreateDeliveryChallanTx(tx, {
        dto,
        branchId,
        lines,
        signatoryName,
        signatoryMode,
        actor,
      }),
    );

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_CREATED,
      entityType: "DeliveryChallan",
      entityId: created.id,
      ...auditActorFields(actor),
      detail: { dcNo: created.dcNo, customerId: created.customerId, branchId },
    }).catch((err) => console.error("[audit] DC create failed:", err));

    return mapDeliveryChallan(created);
  }

  async update(
    id: string,
    dto: UpdateDeliveryChallanDtoType,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    const branchId = existing.branchId;
    await assertUserCanAccessBranch(actor, branchId);

    if (existing.status === DeliveryChallanStatus.DISPATCHED) {
      if (!isDcNoOnlyUpdate(dto)) {
        throw new AppError(
          "Only the DC number can be changed on a dispatched challan",
          422,
        );
      }
      const nextDcNo = dto.dcNo!.trim();
      if (nextDcNo.toLowerCase() === existing.dcNo.toLowerCase()) {
        return existing;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const locked = await lockDeliveryChallanForMutation(tx, id);
        if (locked.status !== DeliveryChallanStatus.DISPATCHED) {
          throw new AppError(
            "Only the DC number can be changed on a dispatched challan",
            422,
          );
        }
        if (nextDcNo.toLowerCase() === locked.dcNo.toLowerCase()) {
          return locked;
        }
        await lockDeliveryChallanCounter(tx);
        await assertUniqueDcNo(nextDcNo, locked.branchId, id, tx);
        await bumpDeliveryChallanCounterIfNeeded(tx, locked.branchId, nextDcNo);
        return tx.deliveryChallan.update({
          where: { id },
          data: { dcNo: nextDcNo },
          include: deliveryChallanInclude,
        });
      });

      void AuditService.log({
        action: AuditAction.DELIVERY_CHALLAN_UPDATED,
        entityType: "DeliveryChallan",
        entityId: id,
        ...auditActorFields(actor),
        detail: { oldDcNo: existing.dcNo, dcNo: updated.dcNo, branchId },
      }).catch((err) => console.error("[audit] DC dcNo update failed:", err));

      return mapDeliveryChallan(updated);
    }

    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be edited", 422);
    }

    const targetBranchId = dto.branchId ?? existing.branchId;
    const branchChanged = targetBranchId !== existing.branchId;
    if (branchChanged) {
      await assertUserCanAccessBranch(actor, targetBranchId);
    }

    if (dto.customerId) {
      await assertActorCanAccessCustomer(actor, dto.customerId);
    }
    const effectiveDcNo = dto.dcNo?.trim() || existing.dcNo;
    if (
      (dto.dcNo && dto.dcNo.trim().toLowerCase() !== existing.dcNo.toLowerCase()) ||
      branchChanged
    ) {
      await assertUniqueDcNo(effectiveDcNo, targetBranchId, id);
    }

    const lines = dto.lineItems
      ? await prepareLines(dto.lineItems, targetBranchId)
      : null;

    if (!lines && branchChanged) {
      const existingInventorySerialIds = (existing.lineItems ?? []).flatMap((l) =>
        (l.serials ?? [])
          .map((s) => s.inventorySerialId)
          .filter((sid): sid is string => Boolean(sid)),
      );
      if (existingInventorySerialIds.length > 0) {
        const serialRows = await prisma.inventoryItemSerial.findMany({
          where: { id: { in: existingInventorySerialIds }, deletedAt: null },
          select: { id: true, branchId: true, serialNumber: true },
        });
        const serialById = new Map(serialRows.map((s) => [s.id, s]));
        for (const sid of existingInventorySerialIds) {
          const serial = serialById.get(sid);
          if (!serial) {
            throw new AppError("One or more inventory serials were not found", 400);
          }
          if (serial.branchId !== targetBranchId) {
            throw new AppError(
              `Serial ${serial.serialNumber} belongs to another branch`,
              403,
            );
          }
        }
      }
    }

    const effectiveCustomerPoId =
      dto.customerPoId !== undefined ? dto.customerPoId : existing.customerPoId;
    const effectiveLines = (lines ?? existing.lineItems ?? []).map((l) => ({
      customerPoLineId: l.customerPoLineId ?? null,
      productId: l.productId ?? null,
      quantity: Number(l.quantity),
    }));
    if (effectiveCustomerPoId) {
      await validateCustomerPoFulfillment(prisma, {
        customerPoId: effectiveCustomerPoId,
        customerId: dto.customerId ?? existing.customerId,
        branchId: targetBranchId,
        lines: effectiveLines,
        excludeDcId: id,
        actor,
      });
    } else if (effectiveLines.some((l) => Boolean(l.customerPoLineId))) {
      throw new AppError(
        "Customer PO line references are not allowed when Delivery Challan is not linked to a Customer PO",
        400,
      );
    }
    if (lines && hasInventoryLinkedSerials(lines)) {
      await assertCanUseInventorySerials(actor);
    }

    const updated = await prisma.$transaction((tx) =>
      runUpdateDeliveryChallanTx(tx, {
        id,
        dto,
        branchId: targetBranchId,
        lines,
        actor,
      }),
    );

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_UPDATED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: updated.dcNo, branchId: targetBranchId },
    }).catch((err) => console.error("[audit] DC update failed:", err));

    return mapDeliveryChallan(updated);
  }

  async softDelete(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status === DeliveryChallanStatus.DISPATCHED) {
      throw new AppError("Dispatched delivery challans cannot be deleted", 422);
    }

    // Free the unique dcNo so a new challan can reuse the original number.
    const freedDcNo = `d.${id}`.slice(0, 40);

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockDeliveryChallanForMutation(tx, id);
      if (locked.status === DeliveryChallanStatus.DISPATCHED) {
        throw new AppError("Dispatched delivery challans cannot be deleted", 422);
      }
      return tx.deliveryChallan.update({
        where: { id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          dcNo: freedDcNo,
        },
        include: deliveryChallanInclude,
      });
    });

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_DELETED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: existing.dcNo },
    }).catch((err) => console.error("[audit] DC delete failed:", err));

    return mapDeliveryChallan(updated);
  }

  async cancel(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be cancelled", 422);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockDeliveryChallanForMutation(tx, id);
      if (locked.status !== DeliveryChallanStatus.DRAFT) {
        throw new AppError("Only draft delivery challans can be cancelled", 422);
      }
      return tx.deliveryChallan.update({
        where: { id },
        data: { status: DeliveryChallanStatus.CANCELLED },
        include: deliveryChallanInclude,
      });
    });

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_CANCELLED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: existing.dcNo },
    }).catch((err) => console.error("[audit] DC cancel failed:", err));

    return mapDeliveryChallan(updated);
  }

  async setSignatoryImage(
    id: string,
    storedPath: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be edited", 422);
    }
    if (existing.signatoryImagePath) {
      await deleteStoredSignatory(existing.signatoryImagePath);
    }
    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        signatoryImagePath: storedPath,
        signatoryMode: DeliveryChallanSignatoryMode.IMAGE,
      },
      include: deliveryChallanInclude,
    });
    return mapDeliveryChallan(updated);
  }

  async clearSignatoryImage(
    id: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be edited", 422);
    }
    if (existing.signatoryImagePath) {
      await deleteStoredSignatory(existing.signatoryImagePath);
    }
    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        signatoryImagePath: null,
        signatoryMode: DeliveryChallanSignatoryMode.EMPTY,
      },
      include: deliveryChallanInclude,
    });
    return mapDeliveryChallan(updated);
  }

  resolveSignatoryFile(storedPath: string | null) {
    const abs = resolveSignatoryAbsolutePath(storedPath);
    return abs;
  }

  async dispatch(
    id: string,
    actor: JWTPayload,
    dto: DispatchDeliveryChallanDtoType,
    podUploads: PodUploadFile[] = [],
  ): Promise<IDeliveryChallan> {
    if (podUploads.length > MAX_POD_DOCUMENTS) {
      await deleteStoredPods(podUploads.map((f) => f.path));
      throw new AppError(`Maximum ${MAX_POD_DOCUMENTS} POD documents are allowed`, 400);
    }

    try {
      await this.ensureExists(id, actor);
      const soldAt = new Date();
      await prisma.$transaction(async (tx) => {
        const preLockDc = await tx.deliveryChallan.findFirst({
          where: { id, isDeleted: false },
          select: { id: true, customerPoId: true },
        });
        await lockCustomerPoHeadersInOrder(tx, [preLockDc?.customerPoId]);

        // The lock serializes dispatch against every draft mutation so the
        // serials, customer, and stock movement always describe the same DC.
        const full = await lockDeliveryChallanForMutation(tx, id);
        if (preLockDc && full.customerPoId !== preLockDc.customerPoId) {
          throw new AppError(
            "Delivery challan PO link changed concurrently; please retry",
            409,
          );
        }
        // Treat a zero-file retried dispatch as idempotent success without repeating stock movement.
        // If new POD files were uploaded on an already-dispatched DC, fail clearly so the caller
        // appends them via POST /:id/pod instead of falsely treating the upload as received.
        if (full.status === DeliveryChallanStatus.DISPATCHED) {
          if (podUploads.length > 0) {
            throw new AppError(
              "Delivery challan is already dispatched. Upload additional POD documents via POST /:id/pod",
              409,
            );
          }
          return full;
        }
        if (full.status !== DeliveryChallanStatus.DRAFT) {
          throw new AppError("Only draft delivery challans can be dispatched", 422);
        }

      if (full.customerPoId) {
        await validateCustomerPoFulfillment(tx, {
          customerPoId: full.customerPoId,
          customerId: full.customerId,
          branchId: full.branchId,
          lines: (full.lineItems ?? []).map((l) => ({
            customerPoLineId: l.customerPoLineId ?? null,
            productId: l.productId ?? null,
            quantity: Number(l.quantity),
          })),
          excludeDcId: full.id,
          lockPoLines: true,
          actor,
        });
      }

      await validateRequiredSerialsForDispatch(tx, full.lineItems ?? []);
        const linkedSerials = (full.lineItems ?? []).flatMap((line) =>
          (line.serials ?? [])
            .filter((serial) => serial.inventorySerialId)
            .map((serial) => serial.inventorySerialId!),
        );
        const uniqueLinkedSerialIds = [...new Set(linkedSerials)];
        if (uniqueLinkedSerialIds.length !== linkedSerials.length) {
          throw new AppError(
            "Duplicate inventory serial numbers are linked to this challan",
            400,
          );
        }

        if (uniqueLinkedSerialIds.length) {
          await assertCanUseInventorySerials(actor);
          const serialRows = await tx.inventoryItemSerial.findMany({
            where: {
              id: { in: uniqueLinkedSerialIds },
              branchId: full.branchId,
              deletedAt: null,
            },
            select: {
              id: true,
              productId: true,
              branchId: true,
              serialNumber: true,
              status: true,
            },
          });
          if (serialRows.length !== uniqueLinkedSerialIds.length) {
            throw new AppError("One or more inventory serials were not found", 400);
          }
          for (const serial of serialRows) {
            if (serial.branchId !== full.branchId) {
              throw new AppError(
                `Serial ${serial.serialNumber} belongs to another branch`,
                403,
              );
            }
            if (serial.status !== "IN_STOCK") {
              throw new AppError(
                `Serial ${serial.serialNumber} is not in stock`,
                422,
              );
            }
          }

          const claimed = await tx.inventoryItemSerial.updateMany({
            where: {
              id: { in: uniqueLinkedSerialIds },
              branchId: full.branchId,
              status: "IN_STOCK",
              deletedAt: null,
            },
            data: {
              status: "SOLD",
              customerId: full.customerId,
              soldAt,
            },
          });
          if (claimed.count !== uniqueLinkedSerialIds.length) {
            throw new AppError("One or more inventory serials are no longer in stock", 422);
          }

          const quantityByProduct = new Map<string, number>();
          for (const serial of serialRows) {
            quantityByProduct.set(
              serial.productId,
              (quantityByProduct.get(serial.productId) ?? 0) + 1,
            );
          }

          for (const [productId, quantity] of quantityByProduct) {
            const stock = await tx.inventoryBranchStock.updateMany({
              where: {
                productId,
                branchId: full.branchId,
                quantity: { gte: quantity },
              },
              data: { quantity: { decrement: quantity } },
            });
            if (stock.count !== 1) {
              throw new AppError("Insufficient inventory stock for this challan", 422);
            }
            const stockAfter = await tx.inventoryBranchStock.findUnique({
              where: {
                productId_branchId: {
                  productId,
                  branchId: full.branchId,
                },
              },
              select: { quantity: true },
            });
            await tx.inventoryMovement.create({
              data: {
                productId,
                branchId: full.branchId,
                type: InventoryMovementType.SUBTRACT,
                quantity,
                balanceAfter: stockAfter?.quantity ?? 0,
                reason: `Delivery Challan ${full.dcNo}`,
                referenceType: "DeliveryChallan",
                referenceId: full.id,
                createdByUserId: actor.role === "TECHNICIAN" ? null : actor.id,
              },
            });
          }
        }

        // Dispatch dates are date-only values. Normalize in UTC so the
        // container's timezone cannot shift the stored calendar day.
        const dispatchDate = new Date(`${dto.dispatchDate}T00:00:00.000Z`);
        const hasPod = podUploads.length > 0;
        const podDueDate = hasPod ? null : new Date(dispatchDate);
        if (podDueDate) {
          podDueDate.setUTCDate(podDueDate.getUTCDate() + 3);
        }
        const hasCourier = Boolean(dto.courierCompany);
        const claimed = await tx.deliveryChallan.updateMany({
          where: { id, status: DeliveryChallanStatus.DRAFT, isDeleted: false },
          data: {
            status: DeliveryChallanStatus.DISPATCHED,
            dispatchedAt: soldAt,
            dispatchDate,
            courierCompany: hasCourier ? dto.courierCompany! : (full.courierCompany ?? null),
            courierOtherName: hasCourier ? (dto.courierOtherName ?? null) : (full.courierOtherName ?? null),
            selfCompanyName: hasCourier ? null : (full.selfCompanyName ?? null),
            selfPersonName: hasCourier
              ? (dto.courierCompany === "SELF" ? dto.selfPersonName ?? null : null)
              : (full.selfPersonName ?? null),
            docketNumber: hasCourier
              ? (dto.courierCompany === "SELF" ? null : dto.docketNumber ?? null)
              : (full.docketNumber ?? null),
            trackingLink: hasCourier
              ? (dto.courierCompany === "SELF"
                ? null
                : dto.trackingLink === undefined
                ? buildCourierTrackingLink(dto.courierCompany!, dto.docketNumber ?? "")
                : dto.trackingLink)
              : (dto.trackingLink === undefined ? (full.trackingLink ?? null) : dto.trackingLink),
            podDueDate,
            podStatus: hasPod ? "RECEIVED" : "PENDING",
            podReceivedAt: hasPod ? soldAt : null,
            ...(hasPod
              ? {
                  podFilePath: podUploads[0].path,
                  podFileName: podUploads[0].name,
                }
              : {}),
          },
        });
        if (claimed.count !== 1) {
          throw new AppError(
            "Only draft delivery challans can be dispatched",
            422,
          );
        }
        if (hasPod) {
          await tx.deliveryChallanPodDocument.createMany({
            data: podUploads.map((file) => ({
              deliveryChallanId: id,
              filePath: file.path,
              fileName: file.name,
            })),
          });
        }
        const auditActor = auditActorFields(actor);
        await tx.auditLog.create({
          data: {
            action: AuditAction.DELIVERY_CHALLAN_DISPATCHED,
            entityType: "DeliveryChallan",
            entityId: id,
            actorName: auditActor.actorName,
            actorType: auditActor.actorType,
            performedByUserId: actor.role === "TECHNICIAN" ? null : actor.id,
            performedByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
            detail: {
              dcNo: full.dcNo,
              addWarranty: full.addWarranty,
              ...(hasPod ? { podDocumentCount: podUploads.length } : {}),
            },
          },
        });
        return full;
      });
    } catch (error) {
      await deleteStoredPods(podUploads.map((f) => f.path));
      throw error;
    }

    return this.ensureExists(id, actor);
  }

  async receivePod(
    id: string,
    podUploads: PodUploadFile[],
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    if (podUploads.length === 0) {
      throw new AppError("Select the signed POD file", 400);
    }
    if (podUploads.length > MAX_POD_DOCUMENTS) {
      await deleteStoredPods(podUploads.map((f) => f.path));
      throw new AppError(`Maximum ${MAX_POD_DOCUMENTS} POD documents are allowed`, 400);
    }

    let persisted = false;
    try {
      const existing = await this.ensureExists(id, actor);
      if (existing.status !== DeliveryChallanStatus.DISPATCHED) {
        throw new AppError("A signed POD can only close a dispatched delivery", 422);
      }

      const receivedAt = new Date();
      await prisma.$transaction(async (tx) => {
        const full = await lockDeliveryChallanForMutation(tx, id);
        const existingDocCount = await tx.deliveryChallanPodDocument.count({
          where: { deliveryChallanId: id },
        });
        const hasLegacyPod = Boolean(existingDocCount === 0 && full.podFilePath && full.podFileName);
        const effectiveExistingCount = hasLegacyPod ? 1 : existingDocCount;
        if (effectiveExistingCount + podUploads.length > MAX_POD_DOCUMENTS) {
          throw new AppError(
            `Maximum ${MAX_POD_DOCUMENTS} POD documents are allowed per delivery challan`,
            400,
          );
        }

        const docsToCreate = [
          ...(hasLegacyPod
            ? [
                {
                  deliveryChallanId: id,
                  filePath: full.podFilePath!,
                  fileName: full.podFileName!,
                },
              ]
            : []),
          ...podUploads.map((file) => ({
            deliveryChallanId: id,
            filePath: file.path,
            fileName: file.name,
          })),
        ];

        await tx.deliveryChallanPodDocument.createMany({
          data: docsToCreate,
        });

        await tx.deliveryChallan.updateMany({
          where: {
            id,
            branchId: existing.branchId,
            status: DeliveryChallanStatus.DISPATCHED,
            isDeleted: false,
          },
          data: {
            podStatus: "RECEIVED",
            podReceivedAt: full.podReceivedAt ?? receivedAt,
            podDueDate: null,
            ...(!full.podFileName
              ? {
                  podFilePath: podUploads[0].path,
                  podFileName: podUploads[0].name,
                }
              : {}),
          },
        });

        const auditActor = auditActorFields(actor);
        await tx.auditLog.create({
          data: {
            action: AuditAction.DELIVERY_CHALLAN_POD_RECEIVED,
            entityType: "DeliveryChallan",
            entityId: id,
            actorName: auditActor.actorName,
            actorType: auditActor.actorType,
            performedByUserId: actor.role === "TECHNICIAN" ? null : actor.id,
            performedByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
            detail: {
              dcNo: full.dcNo,
              fileName: podUploads[0].name,
              fileNames: podUploads.map((f) => f.name),
              receivedAt: (full.podReceivedAt ?? receivedAt).toISOString(),
            },
          },
        });
        persisted = true;
      });
      return await this.ensureExists(id, actor);
    } finally {
      if (!persisted) {
        await deleteStoredPods(podUploads.map((f) => f.path));
      }
    }
  }

  async getPodDocumentFile(id: string, docId: string, actor: JWTPayload) {
    const existing = await this.ensureExists(id, actor);
    const doc = await prisma.deliveryChallanPodDocument.findFirst({
      where: { id: docId, deliveryChallanId: existing.id },
      select: { filePath: true, fileName: true },
    });
    if (!doc?.filePath || !doc.fileName) {
      throw new AppError("Signed POD document not found", 404);
    }
    const absolutePath = resolvePodAbsolutePath(doc.filePath);
    if (!absolutePath) throw new AppError("Signed POD document not found", 404);
    return { absolutePath, fileName: doc.fileName };
  }

  async removePodDocument(
    id: string,
    docId: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    let removedFilePath: string | null = null;

    await prisma.$transaction(async (tx) => {
      const full = await lockDeliveryChallanForMutation(tx, existing.id);
      const doc = await tx.deliveryChallanPodDocument.findFirst({
        where: { id: docId, deliveryChallanId: existing.id },
      });
      if (!doc) {
        throw new AppError("Signed POD document not found", 404);
      }

      removedFilePath = doc.filePath;
      await tx.deliveryChallanPodDocument.delete({ where: { id: doc.id } });

      const remainingDocs = await tx.deliveryChallanPodDocument.findMany({
        where: { deliveryChallanId: existing.id },
        orderBy: [{ id: "asc" }],
        select: { id: true, filePath: true, fileName: true },
      });

      const hasRemaining = remainingDocs.length > 0;
      const nextDueDate =
        !hasRemaining &&
        full.status === DeliveryChallanStatus.DISPATCHED &&
        full.dispatchDate
          ? (() => {
              const due = new Date(full.dispatchDate);
              due.setUTCDate(due.getUTCDate() + 3);
              return due;
            })()
          : null;

      await tx.deliveryChallan.updateMany({
        where: {
          id: existing.id,
          branchId: existing.branchId,
          isDeleted: false,
        },
        data: hasRemaining
          ? {
              podStatus: "RECEIVED",
              podReceivedAt: full.podReceivedAt ?? new Date(),
              podDueDate: null,
              podFilePath: remainingDocs[0].filePath,
              podFileName: remainingDocs[0].fileName,
            }
          : {
              podStatus: "PENDING",
              podReceivedAt: null,
              podDueDate: nextDueDate,
              podFilePath: null,
              podFileName: null,
            },
      });
    });

    if (removedFilePath) {
      await deleteStoredPods([removedFilePath]);
    }

    return await this.ensureExists(id, actor);
  }

  async removeLegacyPodFile(
    id: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    let removedFilePath: string | null = null;

    await prisma.$transaction(async (tx) => {
      const full = await lockDeliveryChallanForMutation(tx, existing.id);
      const documentCount = await tx.deliveryChallanPodDocument.count({
        where: { deliveryChallanId: existing.id },
      });
      if (documentCount > 0) {
        throw new AppError(
          "Remove POD documents individually from the document list",
          409,
        );
      }
      if (!full.podFilePath || !full.podFileName) {
        throw new AppError("Signed POD file not found", 404);
      }

      removedFilePath = full.podFilePath;
      const dueDate =
        full.status === DeliveryChallanStatus.DISPATCHED && full.dispatchDate
          ? new Date(full.dispatchDate)
          : null;
      if (dueDate) dueDate.setUTCDate(dueDate.getUTCDate() + 3);

      await tx.deliveryChallan.updateMany({
        where: {
          id: existing.id,
          branchId: existing.branchId,
          isDeleted: false,
        },
        data: {
          podFilePath: null,
          podFileName: null,
          podStatus: "PENDING",
          podReceivedAt: null,
          podDueDate: dueDate,
        },
      });
    });

    if (removedFilePath) await deleteStoredPod(removedFilePath);
    return this.ensureExists(id, actor);
  }

  async getPodFile(id: string, actor: JWTPayload) {
    const row = await prisma.deliveryChallan.findFirst({
      where: { id, isDeleted: false },
      select: { branchId: true, podFilePath: true, podFileName: true },
    });
    if (!row) throw new AppError("Delivery challan not found", 404);
    await assertUserCanAccessBranch(actor, row.branchId);
    const absolutePath = resolvePodAbsolutePath(row.podFilePath);
    if (!absolutePath || !row.podFileName) throw new AppError("Signed POD file not found", 404);
    return { absolutePath, fileName: row.podFileName };
  }

  async exportPdf(
    id: string,
    actor: JWTPayload,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const dc = await this.ensureExists(id, actor);
    const settings = await quotationSettingsService.getOrCreate();
    const dcSettings = await this.getOrCreateSettings();
    const buffer = await generateDeliveryChallanPdf({
      dc,
      settings,
      orgRecord: settingsToOrgRecord(settings),
      dcSettings,
    });
    const filename = deliveryChallanPdfFilename(
      dc.customer?.companyName ?? "Customer",
      dc.challanDate,
    );
    return { buffer, filename };
  }

  private mapSettings(row: {
    defaultRemark: string;
    defaultAddWarranty: boolean;
    defaultUom: string | null;
    defaultTransportMode: string | null;
    acknowledgmentText: string | null;
    defaultSignatoryName: string | null;
    defaultSignatoryImagePath: string | null;
    letterheadPath: string | null;
  }) {
    return {
      defaultRemark: row.defaultRemark,
      defaultAddWarranty: row.defaultAddWarranty,
      defaultUom: row.defaultUom ?? "No.",
      defaultTransportMode: row.defaultTransportMode,
      acknowledgmentText:
        row.acknowledgmentText?.trim() || DEFAULT_DC_ACKNOWLEDGMENT,
      defaultSignatoryName: row.defaultSignatoryName,
      defaultSignatoryImagePath: row.defaultSignatoryImagePath,
      letterheadPath: row.letterheadPath,
    };
  }

  async getOrCreateSettings() {
    const settings = await prisma.deliveryChallanSettings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        acknowledgmentText: DEFAULT_DC_ACKNOWLEDGMENT,
      },
    });
    return this.mapSettings(settings);
  }

  async updateSettings(
    dto: UpdateDeliveryChallanSettingsDtoType,
    actor: JWTPayload,
  ) {
    await this.getOrCreateSettings();
    const updated = await prisma.deliveryChallanSettings.update({
      where: { id: "default" },
      data: {
        ...(dto.defaultRemark !== undefined && {
          defaultRemark: dto.defaultRemark,
        }),
        ...(dto.defaultAddWarranty !== undefined && {
          defaultAddWarranty: dto.defaultAddWarranty,
        }),
        ...(dto.defaultUom !== undefined && { defaultUom: dto.defaultUom }),
        ...(dto.defaultTransportMode !== undefined && {
          defaultTransportMode: dto.defaultTransportMode,
        }),
        ...(dto.acknowledgmentText !== undefined && {
          acknowledgmentText: dto.acknowledgmentText,
        }),
        ...(dto.defaultSignatoryName !== undefined && {
          defaultSignatoryName: dto.defaultSignatoryName,
        }),
      },
    });
    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_SETTINGS_UPDATED,
      entityType: "DeliveryChallanSettings",
      entityId: "default",
      ...auditActorFields(actor),
      detail: dto as Record<string, unknown>,
    }).catch((err) => console.error("[audit] DC settings failed:", err));
    return this.mapSettings(updated);
  }

  async setSettingsImage(
    field: "letterheadPath" | "defaultSignatoryImagePath",
    storedPath: string,
    actor: JWTPayload,
  ) {
    const current = await prisma.deliveryChallanSettings.findUnique({
      where: { id: "default" },
    });
    if (!current) await this.getOrCreateSettings();
    const prev = current?.[field];
    if (prev) await deleteStoredSignatory(prev);
    const updated = await prisma.deliveryChallanSettings.update({
      where: { id: "default" },
      data: { [field]: storedPath },
    });
    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_SETTINGS_UPDATED,
      entityType: "DeliveryChallanSettings",
      entityId: "default",
      ...auditActorFields(actor),
      detail: { field, storedPath },
    }).catch((err) => console.error("[audit] DC settings image failed:", err));
    return this.mapSettings(updated);
  }

  async clearSettingsImage(
    field: "letterheadPath" | "defaultSignatoryImagePath",
    actor: JWTPayload,
  ) {
    const current = await this.getOrCreateSettings();
    const prev =
      field === "letterheadPath"
        ? current.letterheadPath
        : current.defaultSignatoryImagePath;
    if (prev) await deleteStoredSignatory(prev);
    const updated = await prisma.deliveryChallanSettings.update({
      where: { id: "default" },
      data: { [field]: null },
    });
    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_SETTINGS_UPDATED,
      entityType: "DeliveryChallanSettings",
      entityId: "default",
      ...auditActorFields(actor),
      detail: { field, cleared: true },
    }).catch((err) => console.error("[audit] DC settings image clear failed:", err));
    return this.mapSettings(updated);
  }
}

export default new DeliveryChallanService();
