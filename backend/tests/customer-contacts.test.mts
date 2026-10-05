import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CreateCustomerDto,
  UpdateCustomerDto,
} from "../src/modules/customer/dto.mts";
import { BulkCustomerRowSchema } from "../src/modules/BulkCustomer/dto.mts";

const requiredCustomer = {
  companyName: "Acme Traders",
  pocName: "Primary Contact",
  pocPhone: "9876543210",
  pocEmail: "primary@example.com",
  city: "Pune",
  categoryId: "c".repeat(25),
  customerTypeId: "c".repeat(25),
};

describe("customer primary and secondary contact validation", () => {
  it("accepts and normalizes both complete contacts", () => {
    const parsed = CreateCustomerDto.parse({
      ...requiredCustomer,
      secondaryPocName: " Secondary Contact ",
      secondaryPocPhone: "9876543211",
      secondaryPocEmail: "SECONDARY@example.com",
    });

    assert.equal(parsed.secondaryPocName, "Secondary Contact");
    assert.equal(parsed.secondaryPocPhone, "9876543211");
    assert.equal(parsed.secondaryPocEmail, "secondary@example.com");
  });

  it("requires a name when a secondary phone or email is supplied", () => {
    const phoneWithoutName = CreateCustomerDto.safeParse({
      ...requiredCustomer,
      secondaryPocPhone: "9876543211",
    });
    assert.equal(phoneWithoutName.success, false);
    if (!phoneWithoutName.success) {
      assert.ok(
        phoneWithoutName.error.issues.some(
          (issue) => issue.path[0] === "secondaryPocName",
        ),
      );
    }
  });

  it("allows partial updates so existing secondary data can be merged safely", () => {
    const parsed = UpdateCustomerDto.parse({
      secondaryPocPhone: "9876543211",
    });
    assert.equal(parsed.secondaryPocPhone, "9876543211");
  });

  it("rejects duplicate primary and secondary contacts in bulk imports", () => {
    const parsed = BulkCustomerRowSchema.safeParse({
      companyName: "Acme Traders",
      pocName: "Primary Contact",
      pocPhone: "9876543210",
      pocEmail: "primary@example.com",
      secondaryPocName: "Secondary Contact",
      secondaryPocPhone: "9876543210",
      city: "Pune",
      categoryId: "c".repeat(25),
      customerTypeId: "c".repeat(25),
    });
    assert.equal(parsed.success, false);
  });
});
