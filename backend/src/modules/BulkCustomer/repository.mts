// src/modules/customer/bulk/repository.mts
//
// Strategy
// ────────
// We need to insert up to 500 rows as fast as possible while:
//   1. Generating a unique customerId for every row (sequential IdCounter).
//   2. Detecting duplicate pocPhone, pocEmail, and gstNumber within the
//      payload itself AND against what already exists in the DB.
//   3. Returning per-row created/failed status.
//
// Why NOT prisma.customer.createMany()?
//   createMany() is fast but:
//     • It cannot return the created records (skipDuplicates loses detail).
//     • We need the DB-generated cuid `id` back for the audit log.
//     • Per-row error isolation is impossible — one unique violation aborts all.
//     • It cannot handle M2M relations (productCategories connect).
//
// Approach: chunk into groups of 50, run each chunk inside a transaction
// with individual create() calls.  If one row fails inside the chunk, we
// catch it at the row level (not the transaction level), so other rows in
// the same chunk still succeed.
//
// IdCounter: we grab N IDs in a single atomic upsert at the start of each
// chunk (range-reserve pattern), eliminating N round-trips.
//
// CustomerType resolution: we batch-fetch all distinct customerTypeIds from
// the payload once, building a Map<id, allowsProductCategory> so we can
// guard M2M linking without a per-row DB call.
//
import { prisma } from "@/lib/prisma.mts";
import type { BulkCustomerRowType } from "./dto.mts";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BulkRowSuccess {
  index:       number;
  id:          string;
  customerId:  string;
  companyName: string;
}

export interface BulkRowDbError {
  index:   number;
  company: string | null;
  message: string;
}

export interface BulkInsertResult {
  created: BulkRowSuccess[];
  failed:  BulkRowDbError[];
}

// ─── CustomerType batch resolver ─────────────────────────────────────────────
//
// Fetches all distinct customerTypeIds that appear in the payload and
// returns a Map<customerTypeId, allowsProductCategory>.
// Rows whose customerTypeId is not found are marked as failed in the service
// layer (Zod CUID validation ensures they look valid, but they may not exist).
//
export async function resolveCustomerTypes(
  typeIds: string[],
): Promise<Map<string, boolean>> {
  const unique = [...new Set(typeIds)];
  const types = await prisma.customerType.findMany({
    where:  { id: { in: unique } },
    select: { id: true, allowsProductCategory: true },
  });
  return new Map(types.map((t) => [t.id, t.allowsProductCategory]));
}

// ─── Duplicate pre-flight ─────────────────────────────────────────────────────
//
// Checks the payload for internal duplicates (two rows with same phone/email/GST)
// and DB-level duplicates (already exists in customers table).
// Returns a Map of 0-based indices → error message for rows that must be skipped.
//
export async function detectDuplicates(
  rows: Array<{ index: number; data: BulkCustomerRowType }>,
): Promise<Map<number, string>> {
  // ── 1. Intra-payload duplicates ─────────────────────────────────────────────
  const seenPhone = new Map<string, number>(); // value → first index
  const seenEmail = new Map<string, number>();
  const seenGst   = new Map<string, number>();
  const errors    = new Map<number, string>(); // index → error message

  for (const { index, data } of rows) {
    const phone = data.pocPhone;
    const email = data.pocEmail;
    const gst   = data.gstNumber;

    if (seenPhone.has(phone)) {
      errors.set(index, `Duplicate pocPhone "${phone}" — already at row ${seenPhone.get(phone)! + 1}`);
      continue;
    }
    seenPhone.set(phone, index);

    if (seenEmail.has(email)) {
      errors.set(index, `Duplicate pocEmail "${email}" — already at row ${seenEmail.get(email)! + 1}`);
      continue;
    }
    seenEmail.set(email, index);

    if (gst) {
      if (seenGst.has(gst)) {
        errors.set(index, `Duplicate gstNumber "${gst}" — already at row ${seenGst.get(gst)! + 1}`);
        continue;
      }
      seenGst.set(gst, index);
    }
  }

  // Rows already flagged don't need DB checks
  const cleanRows = rows.filter((r) => !errors.has(r.index));
  if (cleanRows.length === 0) return errors;

  // ── 2. DB-level duplicates (batch lookup — 3 queries total) ─────────────────
  const phones = cleanRows.map((r) => r.data.pocPhone);
  const emails = cleanRows.map((r) => r.data.pocEmail);
  const gsts   = cleanRows.map((r) => r.data.gstNumber).filter(Boolean) as string[];

  const [existingPhones, existingEmails, existingGsts] = await Promise.all([
    prisma.customer.findMany({
      where:  { pocPhone: { in: phones } },
      select: { pocPhone: true },
    }),
    prisma.customer.findMany({
      where:  { pocEmail: { in: emails } },
      select: { pocEmail: true },
    }),
    gsts.length
      ? prisma.customer.findMany({
          where:  { gstNumber: { in: gsts } },
          select: { gstNumber: true },
        })
      : Promise.resolve([]),
  ]);

  const dbPhoneSet = new Set(existingPhones.map((r) => r.pocPhone));
  const dbEmailSet = new Set(existingEmails.map((r) => r.pocEmail));
  const dbGstSet   = new Set(existingGsts.map((r) => r.gstNumber!));

  for (const { index, data } of cleanRows) {
    if (dbPhoneSet.has(data.pocPhone)) {
      errors.set(index, `pocPhone "${data.pocPhone}" already exists in the database`);
    } else if (dbEmailSet.has(data.pocEmail)) {
      errors.set(index, `pocEmail "${data.pocEmail}" already exists in the database`);
    } else if (data.gstNumber && dbGstSet.has(data.gstNumber)) {
      errors.set(index, `gstNumber "${data.gstNumber}" already exists in the database`);
    }
  }

  return errors;
}

// ─── Range-reserve ID counter ─────────────────────────────────────────────────
async function reserveCustomerIds(count: number): Promise<number> {
  const counter = await prisma.idCounter.upsert({
    where:  { prefix: "CUS" },
    update: { lastValue: { increment: count } },
    create: { prefix: "CUS", lastValue: count },
  });
  return counter.lastValue - count;
}

function formatCustomerId(n: number): string {
  return `CUS-${String(n).padStart(4, "0")}`;
}

// ─── Chunk insert ─────────────────────────────────────────────────────────────

const CHUNK_SIZE = 50;

export async function bulkInsertCustomers(
  rows: Array<{ index: number; data: BulkCustomerRowType }>,
  // Pre-fetched type map so we don't hit DB per row
  typeAllowsMap: Map<string, boolean>,
): Promise<BulkInsertResult> {
  const created: BulkRowSuccess[] = [];
  const failed:  BulkRowDbError[] = [];

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);

    const idStart = await reserveCustomerIds(chunk.length);

    await Promise.allSettled(
      chunk.map(async ({ index, data }, chunkOffset) => {
        const customerId = formatCustomerId(idStart + chunkOffset + 1);

        // Determine whether this row's type allows product categories
        const allowsProductCategory =
          typeAllowsMap.get(data.customerTypeId) ?? false;
        const productCategoryIds =
          allowsProductCategory ? (data.productCategoryIds ?? []) : [];

        try {
          const customer = await prisma.customer.create({
            data: {
              customerId,
              companyName:    data.companyName,
              pocName:        data.pocName,
              pocPhone:       data.pocPhone,
              pocEmail:       data.pocEmail,
              city:           data.city,
              address:        data.address,
              gmapLink:       data.gmapLink,
              gstNumber:      data.gstNumber,
              category:     { connect: { id: data.categoryId } },
              customerType: { connect: { id: data.customerTypeId } },
              // gstImageUrl intentionally omitted — JSON bulk import only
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
              // connect() target not found (e.g. invalid categoryId or customerTypeId that
              // slipped through — shouldn't happen after Zod + type resolution, but be safe)
              message = "A referenced record (category, type, or product category) was not found";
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
