import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import fs from "fs";
import type { UpdateQuotationSettingsDtoType } from "./settings.dto.mts";
import {
  normalizeQuotationNotificationSettings,
  type QuotationNotificationSettings,
} from "./notification-settings.mts";
import {
  BRANDING_SLOTS,
  resolveBrandingAbsolutePath,
  type BrandingSlot,
} from "./branding-upload.mts";
import { resolveCompanyStateFromGstCode } from "./gst-state-codes.mts";
import {
  legacyScalarsFromBankAccounts,
  normalizeBankAccountsInput,
  resolveBankAccounts,
} from "./from-signoff.mts";
import {
  DEFAULT_TERMS_PRESETS,
  normalizeTermsPresets,
  type TermsPresetKey,
} from "./terms-presets.mts";

export const DEFAULT_QUOTATION_TERMS = `Terms of Sale

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Delivery is subject to product availability and agreed shipping terms.
(4) Payment terms are as agreed between the parties.
(5) Warranty and support are as per manufacturer / supplier policy.
(6) Title and risk pass to the buyer upon delivery to the agreed ship-to address.`;

export const DEFAULT_INTRO =
  "Your quote is ready for review. Please contact us if you need any changes before the expiry date.";

export const DEFAULT_CLOSING = "Thank you for your business.";

export const DEFAULT_PDF_TEMPLATE: Record<string, boolean> = {
  showLogo: true,
  showLetterhead: true,
  showHeaderBanner: false,
  showCompanyDetails: true,
  showQuoteMeta: true,
  showReferenceNo: true,
  showBillTo: true,
  showShipTo: true,
  showIntro: true,
  showLineItems: true,
  showTotals: true,
  showAmountInWords: true,
  showBankDetails: true,
  showTerms: true,
  showNotes: true,
  showClosing: true,
  showSignature: true,
  showStamp: false,
  showPageNumbers: true,
};

export const DEFAULT_EXCEL_TEMPLATE: Record<string, boolean> = {
  showCompanyDetails: true,
  showQuoteMeta: true,
  showReferenceNo: true,
  showBillTo: true,
  showShipTo: true,
  showIntro: true,
  showLineItems: true,
  showTotals: true,
  showAmountInWords: true,
  showBankDetails: true,
  showTerms: true,
  showNotes: true,
  showClosing: true,
  showSignature: true,
};

export interface IQuotationSettings {
  id: string;
  companyName: string | null;
  companyAddress: string | null;
  companyCity: string | null;
  companyState: string | null;
  companyPincode: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  companyGstin: string | null;
  companyGstState: string | null;
  pan: string | null;
  bankName: string | null;
  bankAccount: string | null;
  ifsc: string | null;
  bankBranch: string | null;
  bankAccountName: string | null;
  swift: string | null;
  bankAccounts: Array<{
    bankName: string;
    bankAccountName: string;
    bankAccount: string;
    ifsc: string;
    bankBranch: string;
    swift: string;
  }>;
  upiQrPath: string | null;
  logoPath: string | null;
  headerBannerPath: string | null;
  letterheadPath: string | null;
  footerImagePath: string | null;
  signatureImagePath: string | null;
  stampImagePath: string | null;
  defaultTerms: string | null;
  termsPresets: Record<TermsPresetKey, string>;
  poDefaultTerms?: string | null;
  poTermsPresets?: Record<string, string> | null;
  defaultUom: string | null;
  defaultValidityDays: number;
  defaultWarranty: string | null;
  defaultDelivery: string | null;
  introText: string | null;
  closingText: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  website: string | null;
  defaultCurrency: string | null;
  defaultGstRate: number | null;
  gstEnabled: boolean;
  showSkuHsn: boolean;
  showUom: boolean;
  showDiscount: boolean;
  reverseCharge: boolean;
  salespersonDefaultId: string | null;
  pdfTemplate: Record<string, boolean>;
  excelTemplate: Record<string, boolean>;
  notificationSettings: QuotationNotificationSettings;
  createdAt: Date;
  updatedAt: Date;
}

import { toPublicQuotationSettings } from "./settings-projection.mts";

export type PublicQuotationSettings = Omit<
  IQuotationSettings,
  "poDefaultTerms" | "poTermsPresets"
>;

export { toPublicQuotationSettings };

function dec(v: unknown): number | null {
  if (v == null) return null;
  return Number(v);
}

function mergeTemplate(
  defaults: Record<string, boolean>,
  stored: unknown,
): Record<string, boolean> {
  if (!stored || typeof stored !== "object") return { ...defaults };
  return { ...defaults, ...(stored as Record<string, boolean>) };
}

function mapSettings(row: any): IQuotationSettings {
  const asRecord = row as Record<string, unknown>;
  const bankAccounts = resolveBankAccounts({
    ...asRecord,
    bankAccounts: row.bankAccounts,
  });
  return {
    ...row,
    bankAccounts,
    defaultValidityDays: row.defaultValidityDays ?? 7,
    defaultUom: row.defaultUom ?? "No.",
    defaultCurrency: row.defaultCurrency ?? "INR",
    defaultTerms: row.defaultTerms ?? DEFAULT_QUOTATION_TERMS,
    termsPresets: normalizeTermsPresets(row.termsPresets),
    defaultGstRate: dec(row.defaultGstRate),
    gstEnabled: row.gstEnabled ?? true,
    showSkuHsn: row.showSkuHsn === true,
    showUom: row.showUom ?? true,
    showDiscount: row.showDiscount === true,
    reverseCharge: row.reverseCharge ?? false,
    pdfTemplate: mergeTemplate(DEFAULT_PDF_TEMPLATE, row.pdfTemplate),
    excelTemplate: mergeTemplate(DEFAULT_EXCEL_TEMPLATE, row.excelTemplate),
    notificationSettings: normalizeQuotationNotificationSettings(
      row.notificationSettings,
    ),
  };
}

class QuotationSettingsService {
  async getOrCreate(): Promise<IQuotationSettings> {
    const existing = await prisma.quotationSettings.findUnique({
      where: { id: "default" },
    });
    if (existing) return mapSettings(existing);

    const created = await prisma.quotationSettings.create({
      data: {
        id: "default",
        defaultUom: "No.",
        defaultValidityDays: 7,
        defaultCurrency: "INR",
        defaultTerms: DEFAULT_QUOTATION_TERMS,
        termsPresets: DEFAULT_TERMS_PRESETS,
        introText: DEFAULT_INTRO,
        closingText: DEFAULT_CLOSING,
        companyGstState: process.env.COMPANY_GST_STATE?.trim() || null,
        pdfTemplate: DEFAULT_PDF_TEMPLATE,
        excelTemplate: DEFAULT_EXCEL_TEMPLATE,
        showSkuHsn: false,
        showDiscount: false,
      },
    });
    return mapSettings(created);
  }

  async update(
    dto: UpdateQuotationSettingsDtoType,
  ): Promise<IQuotationSettings> {
    const current = await this.getOrCreate();

    const data: Record<string, unknown> = { ...dto };
    if (dto.companyGstState !== undefined) {
      const syncedState = resolveCompanyStateFromGstCode(dto.companyGstState);
      if (syncedState) {
        data.companyState = syncedState;
      }
    }
    if (dto.defaultUom !== undefined) {
      data.defaultUom = dto.defaultUom ?? "No.";
    }
    if (dto.termsPresets !== undefined) {
      if (dto.termsPresets === null) {
        data.termsPresets = DEFAULT_TERMS_PRESETS;
      } else {
        const mergedPresets = normalizeTermsPresets({
          ...current.termsPresets,
          ...Object.fromEntries(
            Object.entries(dto.termsPresets).filter(
              ([, v]) => typeof v === "string" && v.trim(),
            ),
          ),
        });
        if (Object.keys(mergedPresets).length > 30) {
          throw new AppError("At most 30 category presets are allowed", 400);
        }
        data.termsPresets = mergedPresets;
      }
    }
    if (dto.pdfTemplate === null) delete data.pdfTemplate;
    if (dto.excelTemplate === null) delete data.excelTemplate;
    if (dto.notificationSettings !== undefined) {
      if (dto.notificationSettings === null) {
        data.notificationSettings = normalizeQuotationNotificationSettings(null);
      } else {
        data.notificationSettings = normalizeQuotationNotificationSettings({
          ...current.notificationSettings,
          ...dto.notificationSettings,
        });
      }
    }

    if (dto.bankAccounts !== undefined) {
      const accounts = normalizeBankAccountsInput(dto.bankAccounts);
      // Prefer JSON banks; mirror bank[0] into legacy scalar columns for older readers.
      delete data.bankName;
      delete data.bankAccountName;
      delete data.bankAccount;
      delete data.ifsc;
      delete data.bankBranch;
      delete data.swift;
      Object.assign(data, legacyScalarsFromBankAccounts(accounts), {
        bankAccounts: accounts,
      });
    }

    const updated = await prisma.quotationSettings.update({
      where: { id: "default" },
      data: data as Parameters<typeof prisma.quotationSettings.update>[0]["data"],
    });
    return mapSettings(updated);
  }

  async updateBrandingSlot(
    slot: BrandingSlot,
    relativePath: string,
  ): Promise<IQuotationSettings> {
    const settings = await this.getOrCreate();
    const field = BRANDING_SLOTS[slot];
    const previousPath = settings[field as keyof IQuotationSettings] as
      | string
      | null;

    let updated;
    try {
      updated = await prisma.quotationSettings.update({
        where: { id: "default" },
        data: { [field]: relativePath },
      });
    } catch (error) {
      // The database still points to the previous asset, so remove the unused new file.
      const newAbs = resolveBrandingAbsolutePath(relativePath);
      if (newAbs) {
        try {
          await fs.promises.unlink(newAbs);
        } catch {
          /* ignore missing/unremovable upload */
        }
      }
      throw error;
    }

    // Delete the previous asset only after the database safely points to the replacement.
    if (previousPath && previousPath !== relativePath) {
      const previousAbs = resolveBrandingAbsolutePath(previousPath);
      if (previousAbs) {
        try {
          await fs.promises.unlink(previousAbs);
        } catch {
          /* ignore missing/unremovable previous asset */
        }
      }
    }

    return mapSettings(updated);
  }

  async removeBrandingSlot(slot: BrandingSlot): Promise<IQuotationSettings> {
    const settings = await this.getOrCreate();
    const field = BRANDING_SLOTS[slot];
    const previousPath = settings[field as keyof IQuotationSettings] as
      | string
      | null;

    const updated = await prisma.quotationSettings.update({
      where: { id: "default" },
      data: { [field]: null },
    });

    if (previousPath) {
      const previousAbs = resolveBrandingAbsolutePath(previousPath);
      if (previousAbs) {
        try {
          await fs.promises.unlink(previousAbs);
        } catch {
          /* ignore missing/unremovable previous asset */
        }
      }
    }

    return mapSettings(updated);
  }

  /** Prefer DB settings, fall back to env for GST state. */
  async resolveCompanyGstState(): Promise<string | null> {
    const settings = await this.getOrCreate();
    return (
      settings.companyGstState?.trim() ||
      process.env.COMPANY_GST_STATE?.trim() ||
      null
    );
  }
}

export default new QuotationSettingsService();
