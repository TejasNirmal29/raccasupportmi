// Product catalog bulk upload (template + spreadsheet import).
import type { JWTPayload } from "@/lib/jwt.mts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";
import AuditService from "@/utils/audit.service.mts";
import {
  buildTemplateWorkbook,
  parseSpreadsheetBuffer,
} from "@/utils/spreadsheetImport.mts";
import inventoryRepository from "./repository.mts";
import {
  BulkProductSheetRowSchema,
  PRODUCT_SHEET_ALIASES,
  type BulkProductCreateResult,
  type BulkProductRowError,
} from "./dto.mts";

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

async function resolveCategoryId(
  categoryName: string | null | undefined,
  cache: Map<string, string | null>,
): Promise<string | null> {
  const raw = categoryName?.trim();
  if (!raw) return null;
  const key = raw.toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;

  const exact = await prisma.productCategory.findFirst({
    where: { name: { equals: raw, mode: "insensitive" } },
    select: { id: true },
  });
  const id = exact?.id ?? null;
  cache.set(key, id);
  return id;
}

export async function buildProductBulkTemplate(): Promise<Buffer> {
  const categories = await prisma.productCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { name: true },
  });
  const categoryNames = categories.map((c) => c.name);
  const catCount = Math.max(categoryNames.length, 1);
  const catListFormula = `='2_Categories'!$A$3:$A$${catCount + 2}`;

  return buildTemplateWorkbook({
    sheetName: "1_Fill_Products",
    guide: {
      title: "Racca CRM — Product bulk upload (fill this tab only)",
      lines: [
        "TABS: 1_Fill_Products = your data · 2_Categories = allowed names · 4_Read_Me = help.",
        "REQUIRED: Product Name.",
        "OPTIONAL: SKU · HSN · UOM · Category · Selling Price · Purchase Price · Default GST % · Default Warranty (months) · Description.",
        "Products are catalog-only (not in Inventory). Add to Inventory later when you need stock.",
        "SKU must be unique when filled. Leave blank if you do not use SKUs.",
        "Replace the grey sample row, add more products below, save .xlsx, then upload from Products → Bulk upload.",
      ],
      allowedBlocks:
        categoryNames.length > 0
          ? [
              {
                label:
                  "ALLOWED CATEGORIES (also on tab 2_Categories — use dropdown)",
                values: categoryNames,
              },
            ]
          : undefined,
    },
    columns: [
      {
        key: "name",
        header: "Product Name",
        required: true,
        width: 28,
        sample: "EXAMPLE Copper cable 1.5mm",
        help: "Product name (required)",
      },
      {
        key: "sku",
        header: "SKU",
        required: false,
        width: 14,
        sample: "",
        help: "Unique SKU (optional)",
      },
      {
        key: "hsnSac",
        header: "HSN",
        required: false,
        width: 12,
        sample: "8544",
        help: "GST HSN code",
      },
      {
        key: "unit",
        header: "UOM",
        required: false,
        width: 10,
        sample: "No.",
        help: "Unit of measure (e.g. No., Mtr, Lot)",
      },
      {
        key: "category",
        header: "Category",
        required: false,
        width: 18,
        sample: categoryNames[0] ?? "",
        help: "Must match an existing category name (dropdown)",
        listFormula: categoryNames.length ? catListFormula : undefined,
      },
      {
        key: "unitPrice",
        header: "Selling Price",
        required: false,
        width: 14,
        sample: "100",
        help: "Quote / list price",
      },
      {
        key: "purchasePrice",
        header: "Purchase Price",
        required: false,
        width: 14,
        sample: "80",
        help: "Default PO cost",
      },
      {
        key: "defaultGstRate",
        header: "Default GST %",
        required: false,
        width: 12,
        sample: "18",
        help: "GST percent 0–100",
      },
      {
        key: "defaultWarrantyMonths",
        header: "Default Warranty (months)",
        required: false,
        width: 18,
        sample: "12",
        help: "Warranty months 1–120",
      },
      {
        key: "description",
        header: "Description",
        required: false,
        width: 32,
        sample: "",
        help: "Specs / notes (optional)",
      },
    ],
    listSheets: [
      {
        name: "2_Categories",
        columnHeader: "Allowed Category names (use exactly)",
        values: categoryNames.length ? categoryNames : ["(none configured)"],
      },
    ],
    instructions: [
      "Open tab 1_Fill_Products — that is the ONLY tab for your product rows.",
      "Tab 2_Categories is a lookup list for the Category dropdown.",
      "Required: Product Name. All other columns are optional.",
      "Imported products stay in the catalog (not Inventory) until you Add to Inventory.",
      "SKU must be unique across products when provided.",
      "Keep the dark-blue header row. Upload the whole .xlsx — the system reads the Fill tab automatically.",
      "Upload limit: 500 rows, 5 MB. Partial success is allowed — failed rows are reported with row numbers.",
    ],
  });
}

export async function bulkCreateProductsFromSheet(
  buffer: Buffer,
  fileName: string,
  actor: JWTPayload,
  ip?: string,
): Promise<BulkProductCreateResult> {
  if (actor.role === "TECHNICIAN") {
    throw new AppError(
      "Technicians cannot create, edit, or delete inventory items",
      403,
    );
  }

  const sheetRows = await parseSpreadsheetBuffer(
    buffer,
    fileName,
    PRODUCT_SHEET_ALIASES,
    {
      preferredSheetNames: [
        "1_Fill_Products",
        "Fill Products",
        "Products",
        "Data",
      ],
    },
  );

  const created: BulkProductCreateResult["created"] = [];
  const failed: BulkProductRowError[] = [];
  const usedSkus = new Set<string>();
  const categoryCache = new Map<string, string | null>();

  for (let i = 0; i < sheetRows.length; i++) {
    const raw = sheetRows[i]!;
    const excelRow = Number(raw.__excelRow) || undefined;
    const parsed = BulkProductSheetRowSchema.safeParse({
      name: raw.name,
      ...(raw.sku ? { sku: raw.sku } : {}),
      ...(raw.hsnSac ? { hsnSac: raw.hsnSac } : {}),
      ...(raw.unit ? { unit: raw.unit } : {}),
      ...(raw.category ? { category: raw.category } : {}),
      ...(raw.unitPrice !== undefined && raw.unitPrice !== ""
        ? { unitPrice: raw.unitPrice }
        : {}),
      ...(raw.purchasePrice !== undefined && raw.purchasePrice !== ""
        ? { purchasePrice: raw.purchasePrice }
        : {}),
      ...(raw.defaultGstRate !== undefined && raw.defaultGstRate !== ""
        ? { defaultGstRate: raw.defaultGstRate }
        : {}),
      ...(raw.defaultWarrantyMonths !== undefined &&
      raw.defaultWarrantyMonths !== ""
        ? { defaultWarrantyMonths: raw.defaultWarrantyMonths }
        : {}),
      ...(raw.description ? { description: raw.description } : {}),
    });

    if (!parsed.success) {
      failed.push({
        index: i,
        excelRow,
        name: raw.name || null,
        errors: parsed.error.issues.map(
          (e) => `${e.path.join(".") || "root"}: ${e.message}`,
        ),
      });
      continue;
    }

    const row = parsed.data;
    const sku = row.sku?.trim() || null;

    try {
      if (sku) {
        const skuKey = sku.toLowerCase();
        if (usedSkus.has(skuKey)) {
          throw new Error(`Duplicate SKU in file: ${sku}`);
        }
        const conflict = await inventoryRepository.findBySku(sku);
        if (conflict) throw new Error(`SKU already exists: ${sku}`);
        usedSkus.add(skuKey);
      }

      let productCategoryId: string | null = null;
      if (row.category?.trim()) {
        productCategoryId = await resolveCategoryId(row.category, categoryCache);
        if (!productCategoryId) {
          throw new Error(
            `Unknown category "${row.category}". Use a name from tab 2_Categories.`,
          );
        }
      }

      const item = await inventoryRepository.create({
        sku,
        name: row.name,
        description: row.description ?? null,
        hsnSac: row.hsnSac ?? null,
        unit: row.unit ?? null,
        unitPrice: row.unitPrice ?? null,
        purchasePrice: row.purchasePrice ?? null,
        defaultGstRate: row.defaultGstRate ?? null,
        defaultWarrantyMonths: row.defaultWarrantyMonths ?? null,
        trackInventory: false,
        requireSerialNumbers: false,
        reorderLevel: null,
        isActive: true,
        productCategoryId,
      });

      created.push({ id: item.id, name: item.name, sku: item.sku });

      void AuditService.log({
        action: AuditAction.INVENTORY_ITEM_CREATED,
        entityType: "Product",
        entityId: item.id,
        ...auditActorFields(actor),
        detail: { sku: item.sku, name: item.name, bulk: true },
        ipAddress: ip,
      }).catch((err) =>
        console.error("[audit] INVENTORY_ITEM_CREATED (bulk) failed:", err),
      );
    } catch (err) {
      failed.push({
        index: i,
        excelRow,
        name: row.name,
        errors: [err instanceof Error ? err.message : "Create failed"],
      });
    }
  }

  return {
    totalSubmitted: sheetRows.length,
    totalCreated: created.length,
    totalFailed: failed.length,
    created,
    failed,
  };
}
