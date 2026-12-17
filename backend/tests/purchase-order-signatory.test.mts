import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CreatePurchaseOrderDto,
  UpdatePurchaseOrderDto,
} from "../src/modules/purchase-orders/dto.mts";
import { resolvePurchaseOrderSignOff } from "../src/modules/purchase-orders/signoff.mts";
import { Role } from "@prisma/client.ts";

const baseCreatePayload = {
  vendorId: "cm00000000000000000000001",
  issueDate: "2026-12-17",
  validUntil: "2026-12-24",
  lineItems: [
    {
      description: "Test item",
      quantity: 1,
      unitPrice: 100,
    },
  ],
};

const adminActor = {
  id: "user-1",
  name: "Admin User",
  email: "admin@example.com",
  role: Role.SUPER_ADMIN,
  branchId: "branch-1",
  branchScope: "ALL" as const,
};

describe("PurchaseOrder signatory DTO validation", () => {
  it("trims signatory fields and converts blanks to null on create", () => {
    const parsed = CreatePurchaseOrderDto.parse({
      ...baseCreatePayload,
      fromName: "  Rajesh Kumar  ",
      fromTitle: "  Procurement Lead ",
      fromPhone: "  +91 9876543210 ",
      fromEmail: "   ",
    });

    assert.equal(parsed.fromName, "Rajesh Kumar");
    assert.equal(parsed.fromTitle, "Procurement Lead");
    assert.equal(parsed.fromPhone, "+91 9876543210");
    assert.equal(parsed.fromEmail, null);
  });

  it("rejects signatory fields exceeding max lengths on create and update", () => {
    assert.throws(() =>
      CreatePurchaseOrderDto.parse({
        ...baseCreatePayload,
        fromName: "a".repeat(121),
      }),
    );
    assert.throws(() =>
      UpdatePurchaseOrderDto.parse({
        fromPhone: "1".repeat(31),
      }),
    );
    assert.throws(() =>
      UpdatePurchaseOrderDto.parse({
        fromEmail: "a".repeat(121),
      }),
    );
  });
});

describe("resolvePurchaseOrderSignOff", () => {
  it("prefers saved per-PO signatory values over settings and actor contact", () => {
    const result = resolvePurchaseOrderSignOff({
      actor: adminActor,
      settings: {
        signatoryName: "Default Signatory",
        signatoryTitle: "Default Title",
        companyPhone: "0000000000",
        companyEmail: "default@company.com",
      },
      actorContact: {
        phone: "1111111111",
        email: "actor@company.com",
        designation: "Manager",
      },
      input: {
        fromName: "Custom PO Signatory",
        fromTitle: "Custom PO Title",
        fromPhone: "9999999999",
        fromEmail: "po@company.com",
      },
    });

    assert.deepEqual(result, {
      fromName: "Custom PO Signatory",
      fromTitle: "Custom PO Title",
      fromPhone: "9999999999",
      fromEmail: "po@company.com",
    });
  });

  it("falls back to settings and actor contact for older records with null PO fields", () => {
    const result = resolvePurchaseOrderSignOff({
      actor: adminActor,
      settings: {
        signatoryName: "Default Signatory",
        signatoryTitle: "Default Title",
        companyPhone: "0000000000",
        companyEmail: "default@company.com",
      },
      actorContact: {
        phone: "1111111111",
        email: "actor@company.com",
        designation: "Manager",
      },
      input: {
        fromName: null,
        fromTitle: null,
        fromPhone: null,
        fromEmail: null,
      },
    });

    assert.deepEqual(result, {
      fromName: "Default Signatory",
      fromTitle: "Default Title",
      fromPhone: "1111111111",
      fromEmail: "actor@company.com",
    });
  });

  it("lets partial custom input override defaults while falling back for omitted fields", () => {
    const result = resolvePurchaseOrderSignOff({
      actor: adminActor,
      settings: {
        signatoryName: "Default Signatory",
        signatoryTitle: "Default Title",
        companyPhone: "0000000000",
        companyEmail: "default@company.com",
      },
      actorContact: {
        phone: "1111111111",
        email: "actor@company.com",
        designation: "Manager",
      },
      input: {
        fromName: "Custom Creator",
        fromEmail: "custom@company.com",
      },
    });

    assert.deepEqual(result, {
      fromName: "Custom Creator",
      fromTitle: "Default Title",
      fromPhone: "1111111111",
      fromEmail: "custom@company.com",
    });
  });
});
