import test from "node:test";
import assert from "node:assert/strict";
import {
  CreatePurchaseOrderDto,
  UpdatePurchaseOrderDto,
  UpdatePurchaseOrderTermsSettingsDto,
} from "../src/modules/purchase-orders/dto.mts";
import {
  resolvePurchaseOrderTermsCategoryUpdate,
  selectPurchaseOrderPdfTerms,
} from "../src/modules/purchase-orders/pdf/terms.mts";
import { toPublicQuotationSettings } from "../src/modules/quotations/settings-projection.mts";
import type { IQuotationSettings } from "../src/modules/quotations/settings.service.mts";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

const { default: purchaseOrderService } = await import(
  "../src/modules/purchase-orders/service.mts"
);
const { prisma } = await import("../src/lib/prisma.mts");

test("CreatePurchaseOrderDto and UpdatePurchaseOrderDto accept termsCategory and nullable terms", () => {
  const created = CreatePurchaseOrderDto.parse({
    vendorId: "cm00000000000000000000001",
    issueDate: "2026-05-01",
    validUntil: "2026-05-15",
    termsCategory: "IT",
    terms: null,
    lineItems: [{ description: "Switch", quantity: 1, unitPrice: 500, gstRate: 18 }],
  });
  assert.equal(created.termsCategory, "IT");
  assert.equal(created.terms, null);

  const updated = UpdatePurchaseOrderDto.parse({
    termsCategory: "NETWORKING",
    terms: "   ",
  });
  assert.equal(updated.termsCategory, "NETWORKING");
  assert.equal(updated.terms, null);
});

test("UpdatePurchaseOrderTermsSettingsDto validates independent PO defaults and presets", () => {
  const parsed = UpdatePurchaseOrderTermsSettingsDto.parse({
    poDefaultTerms: "General PO terms",
    poTermsPresets: {
      IT: "IT PO terms",
      ELV: "ELV PO terms",
      NETWORKING: "Networking PO terms",
      SOFTWARE: "Software PO terms",
    },
  });
  assert.equal(parsed.poDefaultTerms, "General PO terms");
  assert.equal(parsed.poTermsPresets?.IT, "IT PO terms");
  assert.equal(parsed.poTermsPresets?.SOFTWARE, "Software PO terms");
});

test("PO DTOs reject invalid termsCategory and invalid poTermsPresets keys", () => {
  assert.throws(() =>
    CreatePurchaseOrderDto.parse({
      vendorId: "cm00000000000000000000001",
      issueDate: "2026-05-01",
      validUntil: "2026-05-15",
      termsCategory: "invalid_cat",
      lineItems: [{ description: "Switch", quantity: 1, unitPrice: 500, gstRate: 18 }],
    }),
  );

  assert.throws(() =>
    UpdatePurchaseOrderDto.parse({
      termsCategory: "1INVALID",
    }),
  );

  assert.throws(() =>
    UpdatePurchaseOrderTermsSettingsDto.parse({
      poTermsPresets: {
        GENERAL: "Should not be in presets",
      },
    }),
  );

  assert.throws(() =>
    UpdatePurchaseOrderTermsSettingsDto.parse({
      poTermsPresets: {
        "bad-key": "Invalid key",
      },
    }),
  );
});

test("PO DTOs accept valid custom category keys and enforce count and length bounds", () => {
  const created = CreatePurchaseOrderDto.parse({
    vendorId: "cm00000000000000000000001",
    issueDate: "2026-05-01",
    validUntil: "2026-05-15",
    termsCategory: "AMC_SUPPORT",
    lineItems: [{ description: "Switch", quantity: 1, unitPrice: 500, gstRate: 18 }],
  });
  assert.equal(created.termsCategory, "AMC_SUPPORT");

  const updated = UpdatePurchaseOrderDto.parse({
    termsCategory: "CUSTOM_1",
  });
  assert.equal(updated.termsCategory, "CUSTOM_1");

  const settings = UpdatePurchaseOrderTermsSettingsDto.parse({
    poTermsPresets: {
      AMC_SUPPORT: "Annual maintenance terms",
    },
  });
  assert.equal(settings.poTermsPresets?.AMC_SUPPORT, "Annual maintenance terms");

  // Empty preset map is valid
  const emptySettings = UpdatePurchaseOrderTermsSettingsDto.parse({
    poTermsPresets: {},
  });
  assert.deepEqual(emptySettings.poTermsPresets, {});

  // > 40 chars key rejected
  assert.throws(() =>
    UpdatePurchaseOrderTermsSettingsDto.parse({
      poTermsPresets: {
        ["A".repeat(41)]: "Too long key",
      },
    }),
  );

  // > 30 presets rejected
  const thirtyOne: Record<string, string> = {};
  for (let i = 0; i < 31; i++) {
    thirtyOne[`CAT_${i}`] = "Terms";
  }
  assert.throws(() =>
    UpdatePurchaseOrderTermsSettingsDto.parse({
      poTermsPresets: thirtyOne,
    }),
  );

  // > 12000 chars text rejected
  assert.throws(() =>
    UpdatePurchaseOrderTermsSettingsDto.parse({
      poTermsPresets: {
        AMC_SUPPORT: "x".repeat(12001),
      },
    }),
  );
});

test("selectPurchaseOrderPdfTerms preserves legacy fallback only when termsCategory is null", () => {
  assert.equal(selectPurchaseOrderPdfTerms(undefined), "");
  assert.equal(selectPurchaseOrderPdfTerms(null, "GENERAL", "Legacy quote terms"), "");
  assert.equal(selectPurchaseOrderPdfTerms("   ", "IT", "Legacy quote terms"), "");
  assert.equal(
    selectPurchaseOrderPdfTerms(null, null, "  Legacy quote terms  "),
    "Legacy quote terms",
  );
  assert.equal(
    selectPurchaseOrderPdfTerms("   ", null, "Legacy quote terms"),
    "Legacy quote terms",
  );
  assert.equal(
    selectPurchaseOrderPdfTerms("  PO specific terms  ", null, "Legacy quote terms"),
    "PO specific terms",
  );
});

test("toPublicQuotationSettings strips poDefaultTerms and poTermsPresets", () => {
  const settings = {
    id: "default",
    defaultTerms: "Quote terms",
    poDefaultTerms: "PO terms",
    poTermsPresets: { IT: "IT PO terms" },
  } as unknown as IQuotationSettings;

  const projected = toPublicQuotationSettings(settings) as Record<string, unknown>;
  assert.equal(projected.defaultTerms, "Quote terms");
  assert.equal("poDefaultTerms" in projected, false);
  assert.equal("poTermsPresets" in projected, false);
});

test("resolvePurchaseOrderTermsCategoryUpdate preserves legacy state and blocks category removal", () => {
  // Categorized PO cannot become legacy (null)
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate("IT", "IT terms", null, undefined),
    "IT",
  );
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate("GENERAL", "Terms", undefined, null),
    "GENERAL",
  );
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate("IT", "IT terms", "NETWORKING", undefined),
    "NETWORKING",
  );

  // Untouched legacy PO stays legacy when terms are not cleared
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate(null, null, null, null),
    null,
  );
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate(null, "Legacy terms", undefined, undefined),
    null,
  );

  // Explicit clear on a legacy PO with existing terms disables fallback
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate(null, "Legacy terms", null, null),
    "GENERAL",
  );

  // Selecting a category on a legacy PO sets that category
  assert.equal(
    resolvePurchaseOrderTermsCategoryUpdate(null, "Legacy terms", "ELV", undefined),
    "ELV",
  );
});

test("purchaseOrderService.updateTermsSettings and getTermsSettings persist and reload custom/empty categories without reverting to quotation defaultTerms", async () => {
  const origFindUnique = prisma.quotationSettings.findUnique;
  const origUpdate = prisma.quotationSettings.update;
  const storedRow: Record<string, unknown> = {
    id: "default",
    defaultTerms: "Terms of Sale (Quotation Default)",
    termsPresets: { IT: "Quotation IT" },
    poDefaultTerms: null,
    poTermsPresets: null,
  };

  (prisma.quotationSettings as any).findUnique = async () => ({ ...storedRow });
  (prisma.quotationSettings as any).update = async ({ data }: any) => {
    if ("poDefaultTerms" in data) storedRow.poDefaultTerms = data.poDefaultTerms;
    if ("poTermsPresets" in data) {
      storedRow.poTermsPresets =
        data.poTermsPresets === null || typeof data.poTermsPresets !== "object"
          ? null
          : data.poTermsPresets;
    }
    return {
      poDefaultTerms: storedRow.poDefaultTerms,
      poTermsPresets: storedRow.poTermsPresets,
    };
  };

  try {
    const saved = await purchaseOrderService.updateTermsSettings({
      poDefaultTerms: "Custom Vendor PO General Terms",
      poTermsPresets: {
        IT: "Vendor IT Terms",
        ELV: null,
        CUSTOM_CAT: "Custom Category Terms",
      },
    });
    assert.equal(saved.poDefaultTerms, "Custom Vendor PO General Terms");
    assert.deepEqual(saved.poTermsPresets, {
      IT: "Vendor IT Terms",
      ELV: null,
      CUSTOM_CAT: "Custom Category Terms",
    });

    const reloaded = await purchaseOrderService.getTermsSettings();
    assert.equal(reloaded.poDefaultTerms, "Custom Vendor PO General Terms");
    assert.deepEqual(reloaded.poTermsPresets, {
      IT: "Vendor IT Terms",
      ELV: null,
      CUSTOM_CAT: "Custom Category Terms",
    });
  } finally {
    (prisma.quotationSettings as any).findUnique = origFindUnique;
    (prisma.quotationSettings as any).update = origUpdate;
  }
});
