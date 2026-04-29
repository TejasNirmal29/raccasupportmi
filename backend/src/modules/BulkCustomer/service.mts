// src/modules/customer/bulk/service.mts
//
// Pipeline for a single bulk-create request:
//
//   1. Zod-validate every row individually           → collect schema errors
//   2. CustomerType batch resolution                 → build allowsProductCategory map
//                                                       mark rows whose customerTypeId DNE
//   3. Duplicate pre-flight (intra + DB)             → collect conflict errors
//   4. DB insert in chunks of 50                     → collect DB errors
//   5. Fire one audit log per created customer       → non-blocking
//
// The caller always receives a 207 Multi-Status response with a full
// breakdown of created / failed rows regardless of partial failure.
//
import { AuditAction, ActorType } from "@prisma/client.ts";
import AuditService from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { BulkCustomerRowSchema } from "./dto.mts";
import type { BulkCreateResult, BulkRowError } from "./dto.mts";
import {
  resolveCustomerTypes,
  detectDuplicates,
  bulkInsertCustomers,
} from "./repository.mts";

class BulkCustomerService {
  async bulkCreate(
    rawRows:  unknown[],
    actor:    JWTPayload,
    ip?:      string,
  ): Promise<BulkCreateResult> {
    const validRows:  Array<{ index: number; data: import("./dto.mts").BulkCustomerRowType }> = [];
    const failedRows: BulkRowError[] = [];

    // ── Step 1: Per-row Zod validation ─────────────────────────────────────────
    for (let i = 0; i < rawRows.length; i++) {
      const raw    = rawRows[i];
      const result = BulkCustomerRowSchema.safeParse(raw);

      if (!result.success) {
        const errors = result.error.issues.map(
          (e) => `${e.path.join(".") || "root"}: ${e.message}`,
        );
        const company =
          raw && typeof raw === "object" && "companyName" in raw
            ? String((raw as Record<string, unknown>).companyName ?? "")
            : null;

        failedRows.push({ index: i, company, errors });
      } else {
        validRows.push({ index: i, data: result.data });
      }
    }

    if (validRows.length === 0) {
      return {
        totalSubmitted: rawRows.length,
        totalCreated:   0,
        totalFailed:    failedRows.length,
        created:        [],
        failed:         failedRows,
      };
    }

    // ── Step 2: CustomerType batch resolution ──────────────────────────────────
    //
    // Build a map of customerTypeId → allowsProductCategory for all valid rows.
    // Rows that reference a non-existent customerTypeId are flagged here.
    //
    const allTypeIds = validRows.map((r) => r.data.customerTypeId);
    const typeAllowsMap = await resolveCustomerTypes(allTypeIds);

    let insertRows = validRows;
    const typeErrors: BulkRowError[] = [];

    for (const row of validRows) {
      if (!typeAllowsMap.has(row.data.customerTypeId)) {
        typeErrors.push({
          index:   row.index,
          company: row.data.companyName,
          errors:  [`customerTypeId "${row.data.customerTypeId}" does not exist`],
        });
      }
    }

    if (typeErrors.length > 0) {
      const erroredIndices = new Set(typeErrors.map((e) => e.index));
      insertRows = validRows.filter((r) => !erroredIndices.has(r.index));
      failedRows.push(...typeErrors);
    }

    // ── Step 3: Duplicate detection (batch, not per-row) ───────────────────────
    if (insertRows.length > 0) {
      const dupErrors = await detectDuplicates(insertRows);

      if (dupErrors.size > 0) {
        const nextInsertRows: typeof insertRows = [];
        for (const row of insertRows) {
          const msg = dupErrors.get(row.index);
          if (msg) {
            failedRows.push({
              index:   row.index,
              company: row.data.companyName,
              errors:  [msg],
            });
          } else {
            nextInsertRows.push(row);
          }
        }
        insertRows = nextInsertRows;
      }
    }

    // ── Step 4: DB insert ──────────────────────────────────────────────────────
    const { created: dbCreated, failed: dbFailed } =
      insertRows.length > 0
        ? await bulkInsertCustomers(insertRows, typeAllowsMap)
        : { created: [], failed: [] };

    for (const f of dbFailed) {
      failedRows.push({ index: f.index, company: f.company, errors: [f.message] });
    }

    // ── Step 5: Audit (fire-and-forget, one per created row) ──────────────────
    if (dbCreated.length > 0) {
      void Promise.allSettled(
        dbCreated.map((c) =>
          AuditService.log({
            action:            AuditAction.CUSTOMER_CREATED,
            entityType:        "Customer",
            entityId:          c.id,
            actorName:         actor.name,
            actorType:         ActorType.USER,
            performedByUserId: actor.id,
            detail: {
              companyName: c.companyName,
              customerId:  c.customerId,
              source:      "BULK_IMPORT",
            },
            ipAddress: ip,
          }),
        ),
      ).catch((err) => console.error("[audit] bulk CUSTOMER_CREATED failed:", err));
    }

    failedRows.sort((a, b) => a.index - b.index);
    dbCreated.sort((a, b)  => a.index - b.index);

    return {
      totalSubmitted: rawRows.length,
      totalCreated:   dbCreated.length,
      totalFailed:    failedRows.length,
      created: dbCreated.map((c) => ({
        id:          c.id,
        customerId:  c.customerId,
        companyName: c.companyName,
      })),
      failed: failedRows,
    };
  }
}

export default new BulkCustomerService();
