// src/modules/inventory/repository.mts

import { prisma } from "@/lib/prisma.mts";
import { InventorySerialStatus, InventoryMovementType, Prisma } from "@prisma/client.ts";
import { deriveWarrantyStatus } from "./warranty-status.mts";
import { isSerialLikeQuery } from "@/lib/search-shape.mts";
import type {
  IProduct,
  IInventorySerial,
  ProductFilters,
  SerialSearchFilters,
  PaginatedProducts,
  PaginatedInventorySerials,
  CreateProductData,
  UpdateProductData,
  RegisterSaleData,
  IProductSearchResult,
} from "./interface.mts";

// ─── Selects ──────────────────────────────────────────────────────────────────

const productSelect = {
  id: true,
  sku: true,
  name: true,
  description: true,
  hsnSac: true,
  unit: true,
  unitPrice: true,
  purchasePrice: true,
  defaultGstRate: true,
  defaultWarrantyMonths: true,
  trackInventory: true,
  requireSerialNumbers: true,
  reorderLevel: true,
  isActive: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  productCategoryId: true,
  productCategory: { select: { id: true, name: true } },
} satisfies Prisma.ProductSelect;

const productSearchSelect = {
  id: true,
  sku: true,
  name: true,
  description: true,
  hsnSac: true,
  unit: true,
  unitPrice: true,
  purchasePrice: true,
  defaultGstRate: true,
  defaultWarrantyMonths: true,
  trackInventory: true,
  requireSerialNumbers: true,
  productCategoryId: true,
  productCategory: { select: { id: true, name: true } },
} satisfies Prisma.ProductSelect;

function branchStockSelect(branchId: string) {
  return {
    branchStocks: {
      where: { branchId },
      select: {
        branchId: true,
        quantity: true,
        branch: { select: { id: true, name: true, code: true } },
      },
    },
  } satisfies Prisma.ProductSelect;
}

function branchStocksSelectForScope(
  branchId?: string | { in: string[] },
): Prisma.ProductSelect {
  if (typeof branchId === "string") {
    return branchStockSelect(branchId);
  }
  if (branchId && typeof branchId === "object" && Array.isArray(branchId.in)) {
    return {
      branchStocks: {
        where: { branchId: { in: branchId.in } },
        select: {
          branchId: true,
          quantity: true,
          branch: { select: { id: true, name: true, code: true } },
        },
        orderBy: { branch: { name: "asc" } },
      },
    };
  }
  return {
    branchStocks: {
      select: {
        branchId: true,
        quantity: true,
        branch: { select: { id: true, name: true, code: true } },
      },
      orderBy: { branch: { name: "asc" } },
    },
  };
}

const inventorySerialSelect = {
  id: true,
  productId: true,
  branchId: true,
  serialNumber: true,
  status: true,
  customerId: true,
  soldAt: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: { id: true, customerId: true, companyName: true },
  },
  product: {
    select: { id: true, sku: true, name: true, productCategoryId: true },
  },
  warranty: {
    select: {
      id: true,
      startDate: true,
      expiresAt: true,
      periodYears: true,
      periodMonths: true,
      status: true,
    },
  },
} satisfies Prisma.InventoryItemSerialSelect;

type ProductRow = Prisma.ProductGetPayload<{
  select: typeof productSelect;
}>;
type ProductRowWithStock = ProductRow & {
  branchStocks?: {
    branchId: string;
    quantity: unknown;
    branch?: { id: string; name: string; code: string } | null;
  }[];
};
type InventorySerialRow = Prisma.InventoryItemSerialGetPayload<{
  select: typeof inventorySerialSelect;
}>;

// ─── Mappers ──────────────────────────────────────────────────────────────────

function mapItem(row: ProductRow): IProduct {
  const unitPrice = row.unitPrice != null ? Number(row.unitPrice) : null;
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    hsnSac: row.hsnSac,
    unit: row.unit,
    unitPrice,
    sellingPrice: unitPrice,
    purchasePrice:
      row.purchasePrice != null ? Number(row.purchasePrice) : null,
    defaultGstRate:
      row.defaultGstRate != null ? Number(row.defaultGstRate) : null,
    defaultWarrantyMonths: row.defaultWarrantyMonths,
    trackInventory: row.trackInventory,
    requireSerialNumbers: row.requireSerialNumbers,
    reorderLevel: row.reorderLevel != null ? Number(row.reorderLevel) : null,
    isActive: row.isActive,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    productCategoryId: row.productCategoryId,
    productCategory: row.productCategory,
  };
}

type ProductSearchRow = Prisma.ProductGetPayload<{
  select: typeof productSearchSelect;
}>;

function mapProductSearch(row: ProductSearchRow): IProductSearchResult {
  const unitPrice = row.unitPrice != null ? Number(row.unitPrice) : null;
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    hsnSac: row.hsnSac,
    unit: row.unit,
    unitPrice,
    sellingPrice: unitPrice,
    purchasePrice:
      row.purchasePrice != null ? Number(row.purchasePrice) : null,
    defaultGstRate:
      row.defaultGstRate != null ? Number(row.defaultGstRate) : null,
    defaultWarrantyMonths: row.defaultWarrantyMonths,
    trackInventory: row.trackInventory,
    requireSerialNumbers: row.requireSerialNumbers,
    productCategoryId: row.productCategoryId,
    productCategory: row.productCategory,
  };
}

function mapBranchStocks(
  stocks:
    | {
        branchId: string;
        quantity: unknown;
        branch?: { id: string; name: string; code: string } | null;
      }[]
    | undefined,
) {
  return (stocks ?? []).map((s) => ({
    branchId: s.branchId,
    quantity: Number(s.quantity),
    branch: s.branch ?? null,
  }));
}

function mapItemWithStock(row: ProductRowWithStock): IProduct {
  const base = mapItem(row as ProductRow);
  const stock = row.branchStocks?.[0];
  return {
    ...base,
    branchQuantity: stock != null ? Number(stock.quantity) : 0,
  };
}

function mapItemWithAllStocks(row: ProductRowWithStock): IProduct {
  const base = mapItem(row as ProductRow);
  const branchStocks = mapBranchStocks(row.branchStocks);
  const totalQuantity = branchStocks.reduce((sum, s) => sum + s.quantity, 0);
  return {
    ...base,
    branchStocks,
    totalQuantity,
  };
}

function mapSerial(row: InventorySerialRow): IInventorySerial {
  const warrantyStart = row.warranty?.startDate ?? null;
  const warrantyEnd = row.warranty?.expiresAt ?? null;
  const warrantyMonths =
    row.warranty != null
      ? row.warranty.periodYears * 12 + row.warranty.periodMonths
      : null;
  return {
    id: row.id,
    productId: row.productId,
    branchId: row.branchId,
    serialNumber: row.serialNumber,
    status: row.status,
    customerId: row.customerId,
    customer: row.customer,
    soldAt: row.soldAt,
    warrantyStart,
    warrantyEnd,
    warrantyMonths,
    warrantyNotes: null,
    warrantyStatus: deriveWarrantyStatus(warrantyStart, warrantyEnd),
    item: row.product,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ─── Where builders ───────────────────────────────────────────────────────────

function activeItemWhere(
  extra: Prisma.ProductWhereInput = {},
): Prisma.ProductWhereInput {
  return { deletedAt: null, ...extra };
}

function activeSerialWhere(
  extra: Prisma.InventoryItemSerialWhereInput = {},
): Prisma.InventoryItemSerialWhereInput {
  return { deletedAt: null, ...extra };
}

function paginate(page = 1, limit = 25) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  return {
    skip: (safePage - 1) * safeLimit,
    take: safeLimit,
    page: safePage,
    limit: safeLimit,
  };
}

// ─── Repository ───────────────────────────────────────────────────────────────

class InventoryRepository {
  /** Catalog fields only — never scan serials / stock. */
  private catalogSearchWhere(
    search: string,
  ): NonNullable<Prisma.ProductWhereInput["OR"]> {
    return [
      { sku: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
      { hsnSac: { contains: search, mode: "insensitive" } },
    ];
  }

  private async productIdsMatchingSerialPrefix(q: string): Promise<string[]> {
    const rows = await prisma.inventoryItemSerial.findMany({
      where: activeSerialWhere({
        serialNumber: { startsWith: q, mode: "insensitive" },
      }),
      select: { productId: true },
      take: 40,
    });
    return [...new Set(rows.map((r) => r.productId))];
  }

  async findAll(filters: ProductFilters): Promise<PaginatedProducts> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const catalogOr = filters.search
      ? this.catalogSearchWhere(filters.search)
      : undefined;
    const serialProductIds =
      filters.search && isSerialLikeQuery(filters.search)
        ? await this.productIdsMatchingSerialPrefix(filters.search.trim())
        : [];

    const baseWhere: Prisma.ProductWhereInput = {
      ...(filters.isActive !== undefined && { isActive: filters.isActive }),
      ...(filters.productCategoryId && {
        productCategoryId: filters.productCategoryId,
      }),
      ...(filters.trackInventory !== undefined && {
        trackInventory: filters.trackInventory,
      }),
      ...(filters.search && {
        OR: [
          ...catalogOr!,
          ...(serialProductIds.length
            ? [{ id: { in: serialProductIds } }]
            : []),
        ],
      }),
    };
    const where = filters.includeDeleted ? baseWhere : activeItemWhere(baseWhere);

    const singleBranchId =
      typeof filters.branchId === "string" ? filters.branchId : undefined;
    const select = {
      ...productSelect,
      ...branchStocksSelectForScope(filters.branchId),
    };

    const [rows, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select,
      }),
      prisma.product.count({ where }),
    ]);

    const mapped = singleBranchId
      ? (rows as ProductRowWithStock[]).map(mapItemWithStock)
      : (rows as ProductRowWithStock[]).map(mapItemWithAllStocks);

    return {
      data: mapped,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findById(
    id: string,
    includeDeleted = false,
    branchId?: string | { in: string[] },
  ): Promise<IProduct | null> {
    const where = includeDeleted ? { id } : activeItemWhere({ id });
    const singleBranchId = typeof branchId === "string" ? branchId : undefined;
    const select = {
      ...productSelect,
      ...branchStocksSelectForScope(branchId),
    };

    const row = await prisma.product.findFirst({ where, select });
    if (!row) return null;
    return singleBranchId
      ? mapItemWithStock(row as ProductRowWithStock)
      : mapItemWithAllStocks(row as ProductRowWithStock);
  }

  async findBySku(sku: string, excludeId?: string) {
    const value = sku.trim();
    if (!value) return null;
    return prisma.product.findFirst({
      where: activeItemWhere({
        sku: value,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      }),
      select: { id: true },
    });
  }

  async findSerialsByItemId(
    productId: string,
    includeDeleted = false,
    branchId?: string | { in: string[] },
  ): Promise<IInventorySerial[]> {
    const extra: Prisma.InventoryItemSerialWhereInput = {
      productId,
      ...(branchId !== undefined && { branchId }),
    };
    const where = includeDeleted ? extra : activeSerialWhere(extra);

    const rows = await prisma.inventoryItemSerial.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      select: inventorySerialSelect,
    });
    return rows.map(mapSerial);
  }

  async findSerialById(
    serialId: string,
    productId: string,
    includeDeleted = false,
  ): Promise<IInventorySerial | null> {
    const extra: Prisma.InventoryItemSerialWhereInput = {
      id: serialId,
      productId,
    };
    const where = includeDeleted ? extra : activeSerialWhere(extra);

    const row = await prisma.inventoryItemSerial.findFirst({
      where,
      select: inventorySerialSelect,
    });
    return row ? mapSerial(row) : null;
  }

  async findItemBySerialNumber(
    serialNumber: string,
    branchId?: string | { in: string[] },
  ): Promise<{ item: IProduct; serial: IInventorySerial } | null> {
    const row = await prisma.inventoryItemSerial.findFirst({
      where: activeSerialWhere({
        serialNumber: { equals: serialNumber, mode: "insensitive" },
        ...(branchId !== undefined && { branchId }),
      }),
      select: inventorySerialSelect,
    });
    if (!row) return null;

    const serial = mapSerial(row);
    const item = await this.findById(serial.productId);
    return item ? { item, serial } : null;
  }

  async searchSerials(filters: SerialSearchFilters): Promise<IInventorySerial[]> {
    const limit = Math.min(filters.limit ?? 25, 50);
    const q = filters.search?.trim();
    const serialLike = q ? isSerialLikeQuery(q) : false;

    const searchClause: Prisma.InventoryItemSerialWhereInput | undefined = !q
      ? undefined
      : serialLike
        ? {
            serialNumber: { startsWith: q, mode: "insensitive" },
          }
        : {
            OR: [
              {
                product: {
                  OR: [
                    { name: { contains: q, mode: "insensitive" } },
                    { sku: { contains: q, mode: "insensitive" } },
                  ],
                },
              },
              {
                customer: {
                  companyName: { contains: q, mode: "insensitive" },
                },
              },
            ],
          };

    const where = activeSerialWhere({
      ...(filters.customerId && { customerId: filters.customerId }),
      ...(filters.status && { status: filters.status }),
      ...(filters.branchId !== undefined && { branchId: filters.branchId }),
      ...(filters.productId && { productId: filters.productId }),
      ...(searchClause ?? {}),
    });

    const rows = await prisma.inventoryItemSerial.findMany({
      where,
      take: limit,
      orderBy: { updatedAt: "desc" },
      select: inventorySerialSelect,
    });
    return rows.map(mapSerial);
  }

  async findConflictingSerials(
    serialNumbers: string[],
    excludeSerialId?: string,
  ) {
    if (serialNumbers.length === 0) return [];
    return prisma.inventoryItemSerial.findMany({
      where: activeSerialWhere({
        ...(excludeSerialId ? { id: { not: excludeSerialId } } : {}),
        OR: serialNumbers.map((serialNumber) => ({
          serialNumber: { equals: serialNumber, mode: "insensitive" },
        })),
      }),
      select: { serialNumber: true },
    });
  }

  async countInStockSerials(
    productId: string,
    branchId: string,
    tx: Prisma.TransactionClient = prisma,
  ): Promise<number> {
    return tx.inventoryItemSerial.count({
      where: activeSerialWhere({
        productId,
        branchId,
        status: InventorySerialStatus.IN_STOCK,
      }),
    });
  }

  async findSerialsByIds(
    serialIds: string[],
    includeDeleted = false,
  ): Promise<IInventorySerial[]> {
    if (serialIds.length === 0) return [];
    const where = includeDeleted
      ? { id: { in: serialIds } }
      : activeSerialWhere({ id: { in: serialIds } });
    const rows = await prisma.inventoryItemSerial.findMany({
      where,
      select: inventorySerialSelect,
    });
    return rows.map(mapSerial);
  }

  /** Resolve in-stock serials by number for a product + branch (case-insensitive). */
  async findInStockSerialsByNumbers(
    productId: string,
    branchId: string,
    serialNumbers: string[],
  ): Promise<IInventorySerial[]> {
    if (serialNumbers.length === 0) return [];
    const rows = await prisma.inventoryItemSerial.findMany({
      where: activeSerialWhere({
        productId,
        branchId,
        status: InventorySerialStatus.IN_STOCK,
        OR: serialNumbers.map((serialNumber) => ({
          serialNumber: { equals: serialNumber, mode: "insensitive" },
        })),
      }),
      select: inventorySerialSelect,
    });
    return rows.map(mapSerial);
  }

  async addSerials(
    productId: string,
    serialNumbers: string[],
    branchId: string,
    tx: Prisma.TransactionClient = prisma,
  ): Promise<IInventorySerial[]> {
    await tx.inventoryItemSerial.createMany({
      data: serialNumbers.map((serialNumber) => ({
        productId,
        serialNumber,
        branchId,
        status: InventorySerialStatus.IN_STOCK,
      })),
    });
    const rows = await tx.inventoryItemSerial.findMany({
      where: activeSerialWhere({ productId, branchId }),
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      select: inventorySerialSelect,
    });
    return rows.map(mapSerial);
  }

  async updateSerialNumber(
    serialId: string,
    serialNumber: string,
    tx: Prisma.TransactionClient = prisma,
  ): Promise<IInventorySerial> {
    const row = await tx.inventoryItemSerial.update({
      where: { id: serialId },
      data: { serialNumber },
      select: inventorySerialSelect,
    });
    return mapSerial(row);
  }

  async softDeleteSerial(
    serialId: string,
    tx: Prisma.TransactionClient = prisma,
  ): Promise<void> {
    await tx.inventoryItemSerial.update({
      where: { id: serialId },
      data: { deletedAt: new Date(), status: InventorySerialStatus.RETIRED },
    });
  }

  /** Marks serials SOLD inside an (optionally externally-managed) transaction. */
  async markSerialsSold(
    serialIds: string[],
    data: RegisterSaleData,
    tx: Prisma.TransactionClient = prisma,
  ): Promise<IInventorySerial[]> {
    // Conditional update prevents concurrent double-sale of the same serials.
    const claimed = await tx.inventoryItemSerial.updateMany({
      where: activeSerialWhere({
        id: { in: serialIds },
        status: InventorySerialStatus.IN_STOCK,
      }),
      data: {
        status: InventorySerialStatus.SOLD,
        customerId: data.customerId,
        soldAt: data.soldAt,
      },
    });
    if (claimed.count !== serialIds.length) {
      throw new Error("SERIAL_NOT_AVAILABLE");
    }

    const rows = await tx.inventoryItemSerial.findMany({
      where: { id: { in: serialIds } },
      select: inventorySerialSelect,
    });
    return rows.map(mapSerial);
  }

  async searchProducts(q: string, limit: number): Promise<IProductSearchResult[]> {
    const term = q.trim();
    const rows = await prisma.product.findMany({
      where: activeItemWhere({
        isActive: true,
        OR: this.catalogSearchWhere(term),
      }),
      select: productSearchSelect,
      orderBy: { name: "asc" },
      take: limit,
    });
    return rows.map(mapProductSearch);
  }

  async findActiveById(id: string): Promise<IProductSearchResult | null> {
    const row = await prisma.product.findFirst({
      where: activeItemWhere({ id, isActive: true }),
      select: productSearchSelect,
    });
    return row ? mapProductSearch(row) : null;
  }

  async findActiveByIds(ids: string[]): Promise<IProductSearchResult[]> {
    if (ids.length === 0) return [];
    const unique = [...new Set(ids)];
    const rows = await prisma.product.findMany({
      where: activeItemWhere({
        id: { in: unique },
        isActive: true,
      }),
      select: productSearchSelect,
    });
    return rows.map(mapProductSearch);
  }

  /** Case-insensitive exact name match among active catalog products. */
  async findActiveByNameExact(
    name: string,
  ): Promise<IProductSearchResult | null> {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const row = await prisma.product.findFirst({
      where: activeItemWhere({
        isActive: true,
        name: { equals: trimmed, mode: "insensitive" },
      }),
      select: productSearchSelect,
    });
    return row ? mapProductSearch(row) : null;
  }

  /**
   * Find active product by exact name (ci), or create a non-stock catalog item.
   * Uses a Postgres advisory lock so concurrent quote saves do not duplicate.
   */
  async findOrCreateNonStockByName(
    data: CreateProductData,
  ): Promise<{ product: IProduct; created: boolean }> {
    const name = data.name.trim();
    if (!name) {
      throw new Error("Product name is required");
    }

    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtext(${`product:name:${name.toLowerCase()}`}))
      `;

      const existing = await tx.product.findFirst({
        where: activeItemWhere({
          isActive: true,
          name: { equals: name, mode: "insensitive" },
        }),
        select: productSelect,
      });
      if (existing) {
        return { product: mapItem(existing), created: false };
      }

      let sku = data.sku?.trim() || null;
      if (sku) {
        const conflict = await tx.product.findFirst({
          where: activeItemWhere({ sku }),
          select: { id: true },
        });
        if (conflict) sku = null;
      }

      const row = await tx.product.create({
        data: {
          sku,
          name,
          description: data.description ?? null,
          hsnSac: data.hsnSac ?? null,
          unit: data.unit ?? null,
          unitPrice: data.unitPrice ?? null,
          purchasePrice: data.purchasePrice ?? null,
          defaultGstRate: data.defaultGstRate ?? null,
          defaultWarrantyMonths: data.defaultWarrantyMonths ?? null,
          trackInventory: false,
          requireSerialNumbers: false,
          reorderLevel: data.reorderLevel ?? null,
          isActive: data.isActive ?? true,
          productCategoryId: data.productCategoryId ?? null,
        },
        select: productSelect,
      });
      return { product: mapItem(row), created: true };
    });
  }

  async create(data: CreateProductData): Promise<IProduct> {
    const row = await prisma.product.create({
      data: {
        sku: data.sku?.trim() || null,
        name: data.name,
        description: data.description ?? null,
        hsnSac: data.hsnSac ?? null,
        unit: data.unit ?? null,
        unitPrice: data.unitPrice ?? null,
        purchasePrice: data.purchasePrice ?? null,
        defaultGstRate: data.defaultGstRate ?? null,
        defaultWarrantyMonths: data.defaultWarrantyMonths ?? null,
        trackInventory: data.trackInventory ?? false,
        requireSerialNumbers:
          data.trackInventory === false
            ? false
            : (data.requireSerialNumbers ?? true),
        reorderLevel: data.reorderLevel ?? null,
        isActive: data.isActive ?? true,
        productCategoryId: data.productCategoryId ?? null,
      },
      select: productSelect,
    });
    return mapItem(row);
  }

  async update(id: string, data: UpdateProductData): Promise<IProduct> {
    const row = await prisma.product.update({
      where: { id },
      data: {
        ...(data.sku !== undefined && { sku: data.sku }),
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.hsnSac !== undefined && { hsnSac: data.hsnSac }),
        ...(data.unit !== undefined && { unit: data.unit }),
        ...(data.unitPrice !== undefined && { unitPrice: data.unitPrice }),
        ...(data.purchasePrice !== undefined && {
          purchasePrice: data.purchasePrice,
        }),
        ...(data.defaultGstRate !== undefined && {
          defaultGstRate: data.defaultGstRate,
        }),
        ...(data.defaultWarrantyMonths !== undefined && {
          defaultWarrantyMonths: data.defaultWarrantyMonths,
        }),
        ...(data.trackInventory !== undefined && {
          trackInventory: data.trackInventory,
        }),
        ...(data.requireSerialNumbers !== undefined && {
          requireSerialNumbers: data.requireSerialNumbers,
        }),
        ...(data.trackInventory === false && {
          requireSerialNumbers: false,
        }),
        ...(data.reorderLevel !== undefined && {
          reorderLevel: data.reorderLevel,
        }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(data.productCategoryId !== undefined && {
          productCategoryId: data.productCategoryId,
        }),
      },
      select: productSelect,
    });
    return mapItem(row);
  }

  async softDeleteItem(id: string): Promise<void> {
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: { deletedAt: now, isActive: false },
      });
      await tx.inventoryItemSerial.updateMany({
        where: { productId: id, deletedAt: null },
        data: { deletedAt: now, status: InventorySerialStatus.RETIRED },
      });
    });
  }

  // ─── Branch stock (bulk quantity tracking, independent of serials) ─────────

  async getBranchStock(
    productId: string,
    branchId: string,
    tx: Prisma.TransactionClient = prisma,
  ) {
    return tx.inventoryBranchStock.findUnique({
      where: { productId_branchId: { productId, branchId } },
    });
  }

  async upsertBranchStock(
    productId: string,
    branchId: string,
    quantity: number,
    tx: Prisma.TransactionClient = prisma,
  ) {
    return tx.inventoryBranchStock.upsert({
      where: { productId_branchId: { productId, branchId } },
      update: { quantity },
      create: { productId, branchId, quantity },
    });
  }

  /** Atomic increment (creates row at amount if missing). */
  async incrementBranchStock(
    productId: string,
    branchId: string,
    amount: number,
    tx: Prisma.TransactionClient = prisma,
  ) {
    return tx.inventoryBranchStock.upsert({
      where: { productId_branchId: { productId, branchId } },
      update: { quantity: { increment: amount } },
      create: { productId, branchId, quantity: amount },
    });
  }

  /** Atomic decrement; throws INSUFFICIENT_STOCK if qty would go negative. */
  async decrementBranchStockIfEnough(
    productId: string,
    branchId: string,
    amount: number,
    tx: Prisma.TransactionClient = prisma,
  ): Promise<void> {
    const updated = await tx.inventoryBranchStock.updateMany({
      where: {
        productId,
        branchId,
        quantity: { gte: amount },
      },
      data: { quantity: { decrement: amount } },
    });
    if (updated.count === 1) return;

    const existing = await tx.inventoryBranchStock.findUnique({
      where: { productId_branchId: { productId, branchId } },
    });
    if (!existing) {
      throw new Error("INSUFFICIENT_STOCK");
    }
    throw new Error("INSUFFICIENT_STOCK");
  }

  async createMovement(
    data: {
      productId: string;
      branchId: string;
      type: InventoryMovementType;
      quantity: number;
      balanceAfter: number;
      reason?: string | null;
      referenceType?: string | null;
      referenceId?: string | null;
      /** User id only; technicians leave null (audit log carries tech actor). */
      createdByUserId?: string | null;
    },
    tx: Prisma.TransactionClient = prisma,
  ): Promise<void> {
    await tx.inventoryMovement.create({
      data: {
        productId: data.productId,
        branchId: data.branchId,
        type: data.type,
        quantity: data.quantity,
        balanceAfter: data.balanceAfter,
        reason: data.reason ?? null,
        referenceType: data.referenceType ?? null,
        referenceId: data.referenceId ?? null,
        createdByUserId: data.createdByUserId ?? null,
      },
    });
  }
}

export default new InventoryRepository();
