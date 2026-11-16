import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { prisma } from "@/lib/prisma.mts";
import { generateVendorCode } from "@/utils/generateEntityNo.mts";
import {
  buildTemplateWorkbook,
  parseSpreadsheetBuffer,
} from "@/utils/spreadsheetImport.mts";
import { vendorRepository } from "./repository.mts";
import type { IVendor, PaginatedVendors } from "./interface.mts";
import {
  BulkVendorSheetRowSchema,
  VENDOR_SHEET_ALIASES,
  type BulkVendorCreateResult,
  type BulkVendorRowError,
  type CreateVendorDtoType,
  type UpdateVendorDtoType,
  type VendorListQueryDtoType,
} from "./dto.mts";

class VendorService {
  async list(query: VendorListQueryDtoType): Promise<PaginatedVendors> {
    return vendorRepository.findAll(query);
  }

  async getById(id: string): Promise<IVendor> {
    const vendor = await vendorRepository.findById(id);
    if (!vendor) throw new AppError("Vendor not found", 404);
    return vendor;
  }

  async create(dto: CreateVendorDtoType, _actor: JWTPayload): Promise<IVendor> {
    let code = dto.code?.trim() ? dto.code.trim().toUpperCase() : null;

    if (code) {
      const conflict = await vendorRepository.findByCode(code);
      if (conflict) throw new AppError("Vendor code already in use", 409);
    } else {
      code = await prisma.$transaction(async (tx) => generateVendorCode(tx));
      const conflict = await vendorRepository.findByCode(code);
      if (conflict) {
        code = await prisma.$transaction(async (tx) => generateVendorCode(tx));
      }
    }

    return vendorRepository.create({
      name: dto.name,
      code,
      contactName: dto.contactName ?? null,
      phone: dto.phone,
      secondaryPhone: dto.secondaryPhone ?? null,
      email: dto.email,
      secondaryEmail: dto.secondaryEmail ?? null,
      gstNumber: dto.gstNumber ?? null,
      address: dto.address ?? null,
      city: dto.city ?? null,
      state: dto.state ?? null,
      pincode: dto.pincode ?? null,
      services: dto.services,
      brands: dto.brands,
    });
  }

  async buildBulkTemplate(): Promise<Buffer> {
    return buildTemplateWorkbook({
      sheetName: "1_Fill_Vendors",
      guide: {
        title: "Racca CRM — Vendor bulk upload (fill this tab only)",
        lines: [
          "TABS: 1_Fill_Vendors = your data · 4_Read_Me = help. Fill the first tab only.",
          "REQUIRED: Vendor Name · Services · Brands.",
          "Services / Brands: comma-separated (e.g. Installation, AMC  or  Samsung, LG).",
          "OPTIONAL: Contact Person · Primary Phone · Secondary Phone · Primary Email · Secondary Email · GST Number · City · State · Address · PIN Code.",
          "Vendor code (VEN-####) is created automatically — do not add a Code column.",
          "Replace the grey sample row, add more vendors below, save .xlsx, then upload from Vendors → Bulk upload.",
        ],
      },
      columns: [
        {
          key: "name",
          header: "Vendor Name",
          required: true,
          width: 28,
          sample: "EXAMPLE ABC Supplies",
          help: "Vendor / supplier name (required)",
        },
        {
          key: "services",
          header: "Services",
          required: true,
          width: 28,
          sample: "Installation, AMC",
          help: "Comma-separated services (required, at least one)",
        },
        {
          key: "brands",
          header: "Brands",
          required: true,
          width: 28,
          sample: "Samsung, LG",
          help: "Comma-separated brands (required, at least one)",
        },
        {
          key: "contactName",
          header: "Contact Person",
          required: false,
          width: 18,
          sample: "Suresh Patil",
          help: "Contact person name",
        },
        {
          key: "phone",
          header: "Primary Contact No",
          required: false,
          width: 18,
          sample: "9876543210",
          help: "10-digit Indian mobile (required on the add-vendor form)",
        },
        {
          key: "secondaryPhone",
          header: "Secondary Contact No",
          required: false,
          width: 18,
          sample: "",
          help: "10-digit Indian mobile, different from primary",
        },
        {
          key: "email",
          header: "Primary Email",
          required: false,
          width: 26,
          sample: "sales@abc.example",
          help: "Primary email address",
        },
        {
          key: "secondaryEmail",
          header: "Secondary Email",
          required: false,
          width: 26,
          sample: "",
          help: "Secondary email (optional)",
        },
        {
          key: "gstNumber",
          header: "GST Number",
          required: false,
          width: 20,
          sample: "",
          help: "GSTIN if available",
        },
        {
          key: "city",
          header: "City",
          required: false,
          width: 14,
          sample: "Pune",
          help: "City",
        },
        {
          key: "state",
          header: "State",
          required: false,
          width: 14,
          sample: "Maharashtra",
          help: "State",
        },
        {
          key: "address",
          header: "Address",
          required: false,
          width: 28,
          sample: "",
          help: "Street / area address",
        },
        {
          key: "pincode",
          header: "PIN Code",
          required: false,
          width: 12,
          sample: "",
          help: "PIN code",
        },
      ],
      instructions: [
        "Open tab 1_Fill_Vendors — that is the ONLY tab for your vendor rows.",
        "Tab 4_Read_Me has full column help.",
        "Required: Vendor Name, Services, Brands.",
        "Services and Brands: list multiple values separated by commas or semicolons.",
        "Optional: Contact Person, Primary Contact No, Secondary Contact No, Primary Email, Secondary Email, GST Number, City, State, Address, PIN Code.",
        "Vendor codes are auto-generated (VEN-####). Do not include a Code column.",
        "Keep the dark-blue header row. Upload the whole .xlsx — the system reads the Fill tab automatically.",
        "Upload limit: 500 rows, 5 MB. Partial success is allowed — failed rows are reported with row numbers.",
      ],
    });
  }

  async bulkCreateFromSheet(
    buffer: Buffer,
    fileName: string,
    _actor: JWTPayload,
  ): Promise<BulkVendorCreateResult> {
    const sheetRows = await parseSpreadsheetBuffer(
      buffer,
      fileName,
      VENDOR_SHEET_ALIASES,
      {
        preferredSheetNames: [
          "1_Fill_Vendors",
          "Fill Vendors",
          "Vendors",
          "Data",
        ],
      },
    );

    const created: BulkVendorCreateResult["created"] = [];
    const failed: BulkVendorRowError[] = [];
    const usedCodes = new Set<string>();

    for (let i = 0; i < sheetRows.length; i++) {
      const raw = sheetRows[i]!;
      const excelRow = Number(raw.__excelRow) || undefined;
      const parsed = BulkVendorSheetRowSchema.safeParse({
        name: raw.name,
        services: raw.services ?? "",
        brands: raw.brands ?? "",
        ...(raw.contactName ? { contactName: raw.contactName } : {}),
        ...(raw.phone ? { phone: raw.phone } : {}),
        ...(raw.secondaryPhone ? { secondaryPhone: raw.secondaryPhone } : {}),
        ...(raw.email ? { email: raw.email } : {}),
        ...(raw.secondaryEmail ? { secondaryEmail: raw.secondaryEmail } : {}),
        ...(raw.gstNumber ? { gstNumber: raw.gstNumber } : {}),
        ...(raw.address ? { address: raw.address } : {}),
        ...(raw.city ? { city: raw.city } : {}),
        ...(raw.state ? { state: raw.state } : {}),
        ...(raw.pincode ? { pincode: raw.pincode } : {}),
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

      try {
        let code = await prisma.$transaction(async (tx) =>
          generateVendorCode(tx),
        );
        while (
          usedCodes.has(code) ||
          (await vendorRepository.findByCode(code))
        ) {
          code = await prisma.$transaction(async (tx) =>
            generateVendorCode(tx),
          );
        }
        usedCodes.add(code);

        const vendor = await vendorRepository.create({
          name: parsed.data.name,
          code,
          contactName: parsed.data.contactName ?? null,
          phone: parsed.data.phone ?? null,
          secondaryPhone: parsed.data.secondaryPhone ?? null,
          email: parsed.data.email ?? null,
          secondaryEmail: parsed.data.secondaryEmail ?? null,
          gstNumber: parsed.data.gstNumber ?? null,
          address: parsed.data.address ?? null,
          city: parsed.data.city ?? null,
          state: parsed.data.state ?? null,
          pincode: parsed.data.pincode ?? null,
          services: parsed.data.services,
          brands: parsed.data.brands,
        });
        created.push({ id: vendor.id, name: vendor.name, code: vendor.code });
      } catch (err) {
        failed.push({
          index: i,
          excelRow,
          name: parsed.data.name,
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

  async update(
    id: string,
    dto: UpdateVendorDtoType,
    _actor: JWTPayload,
  ): Promise<IVendor> {
    await this.getById(id);

    return vendorRepository.update(id, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.contactName !== undefined && {
        contactName: dto.contactName ?? null,
      }),
      ...(dto.phone !== undefined && { phone: dto.phone ?? null }),
      ...(dto.secondaryPhone !== undefined && {
        secondaryPhone: dto.secondaryPhone ?? null,
      }),
      ...(dto.email !== undefined && { email: dto.email ?? null }),
      ...(dto.secondaryEmail !== undefined && {
        secondaryEmail: dto.secondaryEmail ?? null,
      }),
      ...(dto.gstNumber !== undefined && { gstNumber: dto.gstNumber ?? null }),
      ...(dto.address !== undefined && { address: dto.address ?? null }),
      ...(dto.city !== undefined && { city: dto.city ?? null }),
      ...(dto.state !== undefined && { state: dto.state ?? null }),
      ...(dto.pincode !== undefined && { pincode: dto.pincode ?? null }),
      ...(dto.services !== undefined && { services: dto.services }),
      ...(dto.brands !== undefined && { brands: dto.brands }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
    });
  }

  async softDelete(id: string, _actor: JWTPayload): Promise<IVendor> {
    await this.getById(id);
    return vendorRepository.softDelete(id);
  }
}

export default new VendorService();
