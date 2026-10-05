import { AuditAction, ActorType } from "@prisma/client.ts";
import AuditService from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  buildTemplateWorkbook,
  parseSpreadsheetBuffer,
} from "@/utils/spreadsheetImport.mts";
import {
  BulkCustomerRowSchema,
  BulkCustomerSheetRowSchema,
  CUSTOMER_SHEET_ALIASES,
} from "./dto.mts";
import type {
  BulkCreateResult,
  BulkCustomerRowType,
  BulkRowError,
} from "./dto.mts";
import {
  resolveCustomerTypes,
  detectDuplicates,
  bulkInsertCustomers,
  loadCategoryAndTypeNameMaps,
} from "./repository.mts";

class BulkCustomerService {
  async buildTemplate(): Promise<Buffer> {
    const maps = await loadCategoryAndTypeNameMaps();
    const catCount = Math.max(maps.categoryNames.length, 1);
    const typeCount = Math.max(maps.typeNames.length, 1);
    // List sheets: row1 hint, row2 header, values from row3
    const catListFormula = `='2_Categories'!$A$3:$A$${catCount + 2}`;
    const typeListFormula = `='3_CustomerTypes'!$A$3:$A$${typeCount + 2}`;

    return buildTemplateWorkbook({
      sheetName: "1_Fill_Customers",
      guide: {
        title: "Racca CRM — Customer bulk upload (fill this tab only)",
        lines: [
          "TABS: 1_Fill_Customers = your data · 2_Categories / 3_CustomerTypes = allowed names · 4_Read_Me = help.",
          "REQUIRED: Company Name · Contact Person · Phone · Email · City · Category · Customer Type.",
          "OPTIONAL: Secondary Contact Name · Secondary Phone · Secondary Email · Address · GST Number.",
          "Category & Customer Type: use the dropdown (values come from tabs 2 & 3). Do not invent new names.",
          "Phone: exactly 10 digits starting with 6/7/8/9 (example 9876543210). No +91 or spaces.",
          "Replace the grey sample row, add more rows below, save .xlsx, then upload from Customers → Bulk upload.",
        ],
        allowedBlocks: [
          {
            label:
              "ALLOWED CATEGORIES (also on tab 2_Categories — use dropdown)",
            values: maps.categoryNames,
          },
          {
            label:
              "ALLOWED CUSTOMER TYPES (also on tab 3_CustomerTypes — use dropdown)",
            values: maps.typeNames,
          },
        ],
      },
      columns: [
        {
          key: "companyName",
          header: "Company Name",
          required: true,
          width: 26,
          sample: "EXAMPLE Acme Traders Pvt Ltd",
          help: "Company / shop name (min 2 characters)",
        },
        {
          key: "pocName",
          header: "Contact Person",
          required: true,
          width: 18,
          sample: "Rahul Sharma",
          help: "Point of contact full name",
        },
        {
          key: "pocPhone",
          header: "Phone",
          required: true,
          width: 14,
          sample: "9876543210",
          help: "10-digit Indian mobile (starts 6–9), no +91",
        },
        {
          key: "pocEmail",
          header: "Email",
          required: true,
          width: 26,
          sample: "rahul@acme.example",
          help: "Valid email for the contact person",
        },
        {
          key: "secondaryPocName",
          header: "Secondary Contact Person",
          required: false,
          width: 22,
          sample: "Priya Sharma",
          help: "Optional second point of contact",
        },
        {
          key: "secondaryPocPhone",
          header: "Secondary Phone",
          required: false,
          width: 16,
          sample: "9876543211",
          help: "Optional 10-digit Indian mobile number",
        },
        {
          key: "secondaryPocEmail",
          header: "Secondary Email",
          required: false,
          width: 26,
          sample: "priya@acme.example",
          help: "Optional email for the secondary contact",
        },
        {
          key: "city",
          header: "City",
          required: true,
          width: 14,
          sample: "Pune",
          help: "City name",
        },
        {
          key: "category",
          header: "Category",
          required: true,
          width: 20,
          sample: maps.categoryNames[0] ?? "",
          help: "REQUIRED — pick from dropdown. Must match a green CATEGORY name above",
          listFormula: catListFormula,
        },
        {
          key: "customerType",
          header: "Customer Type",
          required: true,
          width: 20,
          sample: maps.typeNames[0] ?? "",
          help: "REQUIRED — pick from dropdown. Must match a green TYPE name above",
          listFormula: typeListFormula,
        },
        {
          key: "address",
          header: "Address",
          required: false,
          width: 28,
          sample: "12 MG Road",
          help: "Full address (optional)",
        },
        {
          key: "gstNumber",
          header: "GST Number",
          required: false,
          width: 20,
          sample: "",
          help: "15-char GSTIN if available (e.g. 27AAAAA0000A1Z5)",
        },
      ],
      listSheets: [
        {
          name: "2_Categories",
          columnHeader: "Allowed Category names (use exactly)",
          values: maps.categoryNames,
        },
        {
          name: "3_CustomerTypes",
          columnHeader: "Allowed Customer Type names (use exactly)",
          values: maps.typeNames,
        },
      ],
      instructions: [
        "Open tab 1_Fill_Customers — that is the ONLY tab for your customer rows.",
        "Tabs 2_Categories and 3_CustomerTypes are lookup lists for the dropdowns — do not paste customers there.",
        "Tab 4_Read_Me has full column help.",
        "If a category or type is missing, create it in Settings, then download a FRESH template.",
        "Phone: exactly 10 digits, starting with 6, 7, 8, or 9 (no spaces, no +91).",
        "Keep the dark-blue header row. Upload the whole .xlsx file (all tabs) — the system reads the Fill tab automatically.",
        "Upload limit: 500 rows, 5 MB. Partial success is allowed — failed rows are reported with row numbers.",
      ],
    });
  }

  async bulkCreateFromSheet(
    buffer: Buffer,
    fileName: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<BulkCreateResult> {
    const sheetRows = await parseSpreadsheetBuffer(
      buffer,
      fileName,
      CUSTOMER_SHEET_ALIASES,
      {
        preferredSheetNames: [
          "1_Fill_Customers",
          "Fill Customers",
          "Customers",
          "Data",
        ],
      },
    );
    const maps = await loadCategoryAndTypeNameMaps();

    const resolved: Array<{
      index: number;
      excelRow?: number;
      data: BulkCustomerRowType;
    }> = [];
    const failedRows: BulkRowError[] = [];

    for (let i = 0; i < sheetRows.length; i++) {
      const raw = sheetRows[i]!;
      const excelRow = Number(raw.__excelRow) || undefined;
      const parsed = BulkCustomerSheetRowSchema.safeParse({
        companyName: raw.companyName,
        pocName: raw.pocName,
        pocPhone: raw.pocPhone,
        pocEmail: raw.pocEmail,
        secondaryPocName: raw.secondaryPocName,
        secondaryPocPhone: raw.secondaryPocPhone,
        secondaryPocEmail: raw.secondaryPocEmail,
        city: raw.city,
        category: raw.category,
        customerType: raw.customerType,
        ...(raw.address ? { address: raw.address } : {}),
        ...(raw.gstNumber ? { gstNumber: raw.gstNumber.toUpperCase() } : {}),
      });

      if (!parsed.success) {
        failedRows.push({
          index: i,
          excelRow,
          company: raw.companyName || null,
          errors: parsed.error.issues.map(
            (e) => `${e.path.join(".") || "root"}: ${e.message}`,
          ),
        });
        continue;
      }

      const catId = maps.categories.get(
        parsed.data.category.trim().toLowerCase(),
      );
      const typeInfo = maps.types.get(
        parsed.data.customerType.trim().toLowerCase(),
      );

      const errors: string[] = [];
      if (!catId) {
        errors.push(
          `category "${parsed.data.category}" not found — use a name from the Reference sheet`,
        );
      }
      if (!typeInfo) {
        errors.push(
          `customerType "${parsed.data.customerType}" not found — use a name from the Reference sheet`,
        );
      }
      if (errors.length) {
        failedRows.push({
          index: i,
          excelRow,
          company: parsed.data.companyName,
          errors,
        });
        continue;
      }

      resolved.push({
        index: i,
        excelRow,
        data: {
          companyName: parsed.data.companyName,
          pocName: parsed.data.pocName,
          pocPhone: parsed.data.pocPhone,
          pocEmail: parsed.data.pocEmail,
          ...(parsed.data.secondaryPocName
            ? { secondaryPocName: parsed.data.secondaryPocName }
            : {}),
          ...(parsed.data.secondaryPocPhone
            ? { secondaryPocPhone: parsed.data.secondaryPocPhone }
            : {}),
          ...(parsed.data.secondaryPocEmail
            ? { secondaryPocEmail: parsed.data.secondaryPocEmail }
            : {}),
          city: parsed.data.city,
          categoryId: catId!,
          customerTypeId: typeInfo!.id,
          ...(parsed.data.address ? { address: parsed.data.address } : {}),
          ...(parsed.data.gstNumber ? { gstNumber: parsed.data.gstNumber } : {}),
        },
      });
    }

    const insertResult = await this.insertValidatedRows(resolved, actor, ip);
    failedRows.push(...insertResult.failed);
    failedRows.sort((a, b) => a.index - b.index);

    return {
      totalSubmitted: sheetRows.length,
      totalCreated: insertResult.created.length,
      totalFailed: failedRows.length,
      created: insertResult.created,
      failed: failedRows,
    };
  }

  async bulkCreate(
    rawRows: unknown[],
    actor: JWTPayload,
    ip?: string,
  ): Promise<BulkCreateResult> {
    const validRows: Array<{ index: number; data: BulkCustomerRowType }> = [];
    const failedRows: BulkRowError[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const raw = rawRows[i];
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
        totalCreated: 0,
        totalFailed: failedRows.length,
        created: [],
        failed: failedRows,
      };
    }

    const insertResult = await this.insertValidatedRows(validRows, actor, ip);
    failedRows.push(...insertResult.failed);
    failedRows.sort((a, b) => a.index - b.index);

    return {
      totalSubmitted: rawRows.length,
      totalCreated: insertResult.created.length,
      totalFailed: failedRows.length,
      created: insertResult.created,
      failed: failedRows,
    };
  }

  private async insertValidatedRows(
    validRows: Array<{
      index: number;
      excelRow?: number;
      data: BulkCustomerRowType;
    }>,
    actor: JWTPayload,
    ip?: string,
  ): Promise<{
    created: BulkCreateResult["created"];
    failed: BulkRowError[];
  }> {
    const failedRows: BulkRowError[] = [];
    if (validRows.length === 0) return { created: [], failed: [] };

    const allTypeIds = validRows.map((r) => r.data.customerTypeId);
    const typeAllowsMap = await resolveCustomerTypes(allTypeIds);

    let insertRows = validRows;

    for (const row of validRows) {
      if (!typeAllowsMap.has(row.data.customerTypeId)) {
        failedRows.push({
          index: row.index,
          excelRow: row.excelRow,
          company: row.data.companyName,
          errors: [
            `customerTypeId "${row.data.customerTypeId}" does not exist`,
          ],
        });
      }
    }
    if (failedRows.length > 0) {
      const errored = new Set(failedRows.map((e) => e.index));
      insertRows = validRows.filter((r) => !errored.has(r.index));
    }

    if (insertRows.length > 0) {
      const dupErrors = await detectDuplicates(insertRows);
      if (dupErrors.size > 0) {
        const next: typeof insertRows = [];
        for (const row of insertRows) {
          const msg = dupErrors.get(row.index);
          if (msg) {
            failedRows.push({
              index: row.index,
              excelRow: row.excelRow,
              company: row.data.companyName,
              errors: [msg],
            });
          } else {
            next.push(row);
          }
        }
        insertRows = next;
      }
    }

    const { created: dbCreated, failed: dbFailed } =
      insertRows.length > 0
        ? await bulkInsertCustomers(insertRows, typeAllowsMap)
        : { created: [], failed: [] };

    for (const f of dbFailed) {
      const src = insertRows.find((r) => r.index === f.index);
      failedRows.push({
        index: f.index,
        excelRow: src?.excelRow,
        company: f.company,
        errors: [f.message],
      });
    }

    if (dbCreated.length > 0) {
      void Promise.allSettled(
        dbCreated.map((c) =>
          AuditService.log({
            action: AuditAction.CUSTOMER_CREATED,
            entityType: "Customer",
            entityId: c.id,
            actorName: actor.name,
            actorType: ActorType.USER,
            performedByUserId: actor.id,
            detail: {
              companyName: c.companyName,
              customerId: c.customerId,
              source: "BULK_IMPORT",
            },
            ipAddress: ip,
          }),
        ),
      ).catch((err) =>
        console.error("[audit] bulk CUSTOMER_CREATED failed:", err),
      );
    }

    dbCreated.sort((a, b) => a.index - b.index);

    return {
      created: dbCreated.map((c) => ({
        id: c.id,
        customerId: c.customerId,
        companyName: c.companyName,
      })),
      failed: failedRows,
    };
  }
}

export default new BulkCustomerService();
