// src/modules/customer/bulk/repository.mts
import { prisma } from "@/lib/prisma.mts";
import { generatePublicSlug } from "@/modules/customer/public-slug.mts";
import type { BulkCustomerRowType } from "./dto.mts";

export interface BulkRowSuccess {
  index: number;
  id: string;
  customerId: string;
  companyName: string;
}

export interface BulkRowDbError {
  index: number;
  company: string | null;
  message: string;
}

export interface BulkInsertResult {
  created: BulkRowSuccess[];
  failed: BulkRowDbError[];
}

export async function resolveCustomerTypes(
  typeIds: string[],
): Promise<Map<string, boolean>> {
  const unique = [...new Set(typeIds)];
  const types = await prisma.customerType.findMany({
    where: { id: { in: unique } },
    select: { id: true, allowsProductCategory: true },
  });
  return new Map(types.map((t) => [t.id, t.allowsProductCategory]));
}

/** Case-insensitive name → id maps for spreadsheet import. */
export async function loadCategoryAndTypeNameMaps(): Promise<{
  categories: Map<string, string>;
  types: Map<string, { id: string; allowsProductCategory: boolean }>;
  categoryNames: string[];
  typeNames: string[];
}> {
  const [cats, types] = await Promise.all([
    prisma.customerCategory.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.customerType.findMany({
      where: { isActive: true },
      select: { id: true, name: true, allowsProductCategory: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const categories = new Map(
    cats.map((c) => [c.name.trim().toLowerCase(), c.id]),
  );
  const typeMap = new Map(
    types.map((t) => [
      t.name.trim().toLowerCase(),
      { id: t.id, allowsProductCategory: t.allowsProductCategory },
    ]),
  );

  return {
    categories,
    types: typeMap,
    categoryNames: cats.map((c) => c.name),
    typeNames: types.map((t) => t.name),
  };
}

export async function detectDuplicates(
  _rows: Array<{ index: number; data: BulkCustomerRowType }>,
): Promise<Map<number, string>> {
  return new Map();
}

async function reserveCustomerIds(count: number): Promise<number> {
  const counter = await prisma.idCounter.upsert({
    where: { prefix: "CUS" },
    update: { lastValue: { increment: count } },
    create: { prefix: "CUS", lastValue: count },
  });
  return counter.lastValue - count;
}

function formatCustomerId(n: number): string {
  return `CUS-${String(n).padStart(4, "0")}`;
}

const CHUNK_SIZE = 50;

export async function bulkInsertCustomers(
  rows: Array<{ index: number; data: BulkCustomerRowType }>,
  typeAllowsMap: Map<string, boolean>,
): Promise<BulkInsertResult> {
  const created: BulkRowSuccess[] = [];
  const failed: BulkRowDbError[] = [];

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const idStart = await reserveCustomerIds(chunk.length);

    await Promise.allSettled(
      chunk.map(async ({ index, data }, chunkOffset) => {
        const customerId = formatCustomerId(idStart + chunkOffset + 1);

        const allowsProductCategory =
          typeAllowsMap.get(data.customerTypeId) ?? false;
        const productCategoryIds = allowsProductCategory
          ? (data.productCategoryIds ?? [])
          : [];

        try {
          const customer = await prisma.customer.create({
            data: {
              customerId,
              companyName: data.companyName,
              pocName: data.pocName,
              pocPhone: data.pocPhone,
              secondaryPocName: data.secondaryPocName ?? null,
              secondaryPocPhone: data.secondaryPocPhone ?? null,
              pocEmail: data.pocEmail,
              secondaryPocEmail: data.secondaryPocEmail ?? null,
              city: data.city,
              address: data.address,
              gmapLink: data.gmapLink,
              gstNumber: data.gstNumber,
              publicSlug: generatePublicSlug(),
              category: { connect: { id: data.categoryId } },
              customerType: { connect: { id: data.customerTypeId } },
              ...(productCategoryIds.length
                ? {
                    productCategories: {
                      connect: productCategoryIds.map((id) => ({ id })),
                    },
                  }
                : {}),
            },
            select: { id: true, customerId: true, companyName: true },
          });
          created.push({ index, ...customer });
        } catch (err: unknown) {
          let message = "Unknown database error";
          if (err && typeof err === "object" && "code" in err) {
            const e = err as { code: string; meta?: { target?: string[] } };
            if (e.code === "P2002") {
              const field = e.meta?.target?.join(", ") ?? "field";
              message = `Unique constraint violation on: ${field}`;
            } else if (e.code === "P2025") {
              message =
                "A referenced record (category, type, or product category) was not found";
            } else {
              message = `Database error (${e.code})`;
            }
          } else if (err instanceof Error) {
            message = err.message;
          }
          failed.push({ index, company: data.companyName, message });
        }
      }),
    );
  }

  return { created, failed };
}
