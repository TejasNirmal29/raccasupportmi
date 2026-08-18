// src/modules/inventory/interface.mts
//
// ─── Prisma schema dependencies ──────────────────────────────────────────────
// This module is ported from CRMMI (org-scoped) to RaccaSupportMi (single
// tenant, branch-scoped, NO organizationId anywhere). It assumes the
// following Prisma schema additions exist (added by a separate schema task,
// NOT by this module):
//
//   enum InventorySerialStatus { IN_STOCK SOLD RETIRED }
//   enum InventoryMovementType { ADD SUBTRACT SALE ADJUST }
//
//   model InventoryItem {
//     id                String    @id @default(cuid())
//     sku               String    @unique
//     name              String
//     description       String?
//     unit              String?
//     unitPrice         Decimal?  @db.Decimal(12, 2)
//     reorderLevel      Decimal?  @db.Decimal(12, 2)
//     isActive          Boolean   @default(true)
//     deletedAt         DateTime?
//     createdAt         DateTime  @default(now())
//     updatedAt         DateTime  @updatedAt
//     // NOTE: intentionally NO authoritative `quantity` field — stock lives
//     // only on InventoryBranchStock.
//     productCategoryId String?
//     productCategory   ProductCategory? @relation(fields: [productCategoryId], references: [id], onDelete: SetNull)
//     serials           InventoryItemSerial[]
//     branchStocks      InventoryBranchStock[]
//     movements         InventoryMovement[]
//   }
//
//   model InventoryBranchStock {
//     id              String        @id @default(cuid())
//     inventoryItemId String
//     inventoryItem   InventoryItem @relation(fields: [inventoryItemId], references: [id], onDelete: Cascade)
//     branchId        String
//     branch          Branch        @relation(fields: [branchId], references: [id], onDelete: Cascade)
//     quantity        Decimal       @default(0) @db.Decimal(12, 2)
//     updatedAt       DateTime      @updatedAt
//     @@unique([inventoryItemId, branchId])
//   }
//
//   model InventoryMovement {
//     id              String                @id @default(cuid())
//     inventoryItemId String
//     inventoryItem   InventoryItem         @relation(fields: [inventoryItemId], references: [id], onDelete: Cascade)
//     branchId        String
//     branch          Branch                @relation(fields: [branchId], references: [id], onDelete: Restrict)
//     type            InventoryMovementType
//     quantity        Decimal               @db.Decimal(12, 2)
//     balanceAfter    Decimal               @db.Decimal(12, 2)
//     reason          String?
//     createdByUserId String?
//     createdAt       DateTime              @default(now())
//   }
//
//   model InventoryItemSerial {
//     id              String                @id @default(cuid())
//     inventoryItemId String
//     inventoryItem   InventoryItem         @relation(fields: [inventoryItemId], references: [id], onDelete: Cascade)
//     branchId        String?
//     branch          Branch?               @relation(fields: [branchId], references: [id], onDelete: SetNull)
//     serialNumber    String                @unique
//     status          InventorySerialStatus @default(IN_STOCK)
//     customerId      String?
//     customer        Customer?             @relation(fields: [customerId], references: [id], onDelete: SetNull)
//     soldAt          DateTime?             @db.Date
//     warrantyStart   DateTime?             @db.Date
//     warrantyEnd     DateTime?             @db.Date
//     warrantyMonths  Int?
//     warrantyNotes   String?
//     deletedAt       DateTime?
//     createdAt       DateTime              @default(now())
//     updatedAt       DateTime              @updatedAt
//   }
//
//   // Warranty (already exists) gains an optional back-link so tickets/warranty
//   // views can trace a warranty to the exact serial that was sold:
//   //   inventorySerialId String?
//   //   inventorySerial   InventoryItemSerial? @relation(fields: [inventorySerialId], references: [id], onDelete: SetNull)
//
//   // AuditAction enum gains:
//   //   INVENTORY_ITEM_CREATED, INVENTORY_ITEM_UPDATED, INVENTORY_ITEM_DELETED,
//   //   INVENTORY_SERIAL_ADDED, INVENTORY_SERIAL_DELETED,
//   //   INVENTORY_STOCK_ADDED, INVENTORY_STOCK_SUBTRACTED,
//   //   INVENTORY_SALE_REGISTERED
//
import type { InventorySerialStatus } from "@prisma/client.ts";
import type { DerivedWarrantyStatus } from "./warranty-status.mts";

// ─── Core entities ────────────────────────────────────────────────────────────

export interface IInventoryItem {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  unit: string | null;
  unitPrice: number | null;
  reorderLevel: number | null;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  productCategoryId: string | null;
  productCategory: { id: string; name: string } | null;
  /** Populated when a single concrete branchId was requested */
  branchQuantity?: number;
  /** Populated on get-by-id (and list when no single branch) — stock per branch */
  branchStocks?: {
    branchId: string;
    quantity: number;
    branch: { id: string; name: string; code: string } | null;
  }[];
  /** Sum of quantities across branchStocks when returned */
  totalQuantity?: number;
}

export interface IInventorySerial {
  id: string;
  inventoryItemId: string;
  branchId: string | null;
  serialNumber: string;
  status: InventorySerialStatus;
  customerId: string | null;
  customer: { id: string; customerId: string; companyName: string } | null;
  soldAt: Date | null;
  warrantyStart: Date | null;
  warrantyEnd: Date | null;
  warrantyMonths: number | null;
  warrantyNotes: string | null;
  warrantyStatus: DerivedWarrantyStatus;
  item: {
    id: string;
    sku: string;
    name: string;
    productCategoryId: string | null;
  };
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedInventoryItems {
  data: IInventoryItem[];
  meta: PaginationMeta;
}

export interface PaginatedInventorySerials {
  data: IInventorySerial[];
  meta: PaginationMeta;
}

// ─── Branch scope (mirrors the shape returned by lib/branch-scope.mts) ───────

export type BranchScope = string | { in: string[] } | undefined;

// ─── Filters ─────────────────────────────────────────────────────────────────

export interface InventoryItemFilters {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  includeDeleted?: boolean;
  productCategoryId?: string;
  branchId?: BranchScope;
}

export interface SerialSearchFilters {
  search?: string;
  customerId?: string;
  status?: InventorySerialStatus;
  limit?: number;
  branchId?: BranchScope;
  inventoryItemId?: string;
}

// ─── Repository data shapes ───────────────────────────────────────────────────

export interface CreateInventoryItemData {
  sku: string;
  name: string;
  description?: string | null;
  unit?: string | null;
  unitPrice?: number | null;
  reorderLevel?: number | null;
  isActive?: boolean;
  productCategoryId?: string | null;
}

export type UpdateInventoryItemData = Partial<CreateInventoryItemData>;

export interface RegisterSaleData {
  customerId: string | null;
  soldAt: Date;
}

export interface StockAdjustResult {
  inventoryItemId: string;
  branchId: string;
  quantity: number;
}
