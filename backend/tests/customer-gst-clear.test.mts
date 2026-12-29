import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CreateCustomerDto,
  UpdateCustomerDto,
} from "../src/modules/customer/dto.mts";

const baseCreateCustomer = {
  companyName: "Acme Traders",
  pocName: "Priya Rao",
  pocEmail: "priya@acme.example",
  city: "Bengaluru",
  categoryId: "cjld2cjxh0000qzrmn831i7rn",
  customerTypeId: "cjld2cjxh0001qzrmn831i7ro",
};

describe("customer GST number create validation", () => {
  it("leaves gstNumber undefined when omitted", () => {
    const parsed = CreateCustomerDto.parse(baseCreateCustomer);
    assert.equal(parsed.gstNumber, undefined);
  });

  it("normalizes empty, whitespace, and null gstNumber to null", () => {
    const empty = CreateCustomerDto.parse({
      ...baseCreateCustomer,
      gstNumber: "",
    });
    assert.equal(empty.gstNumber, null);

    const spaces = CreateCustomerDto.parse({
      ...baseCreateCustomer,
      gstNumber: "   ",
    });
    assert.equal(spaces.gstNumber, null);

    const explicitNull = CreateCustomerDto.parse({
      ...baseCreateCustomer,
      gstNumber: null,
    });
    assert.equal(explicitNull.gstNumber, null);
  });

  it("accepts and normalizes a valid non-empty gstNumber", () => {
    const parsed = CreateCustomerDto.parse({
      ...baseCreateCustomer,
      gstNumber: " 29abcde1234f1z5 ",
    });
    assert.equal(parsed.gstNumber, "29ABCDE1234F1Z5");
  });

  it("rejects an invalid non-empty gstNumber", () => {
    const parsed = CreateCustomerDto.safeParse({
      ...baseCreateCustomer,
      gstNumber: "INVALID-GST",
    });
    assert.equal(parsed.success, false);
    if (!parsed.success) {
      assert.ok(
        parsed.error.issues.some((issue) => issue.path[0] === "gstNumber"),
      );
    }
  });

  it("rejects non-string gstNumber inputs without coercion", () => {
    for (const value of [[], ["29abcde1234f1z5"], 12345, { gst: "29abcde1234f1z5" }, true]) {
      const parsed = CreateCustomerDto.safeParse({
        ...baseCreateCustomer,
        gstNumber: value,
      });
      assert.equal(parsed.success, false);
      if (!parsed.success) {
        assert.ok(
          parsed.error.issues.some(
            (issue) =>
              issue.path[0] === "gstNumber" && issue.code === "invalid_type",
          ),
        );
      }
    }
  });
});

describe("customer GST number update validation", () => {
  it("clears gstNumber to null when given an empty or whitespace string", () => {
    const empty = UpdateCustomerDto.parse({ gstNumber: "" });
    assert.equal(empty.gstNumber, null);

    const spaces = UpdateCustomerDto.parse({ gstNumber: "   " });
    assert.equal(spaces.gstNumber, null);

    const explicitNull = UpdateCustomerDto.parse({ gstNumber: null });
    assert.equal(explicitNull.gstNumber, null);
  });

  it("leaves gstNumber undefined when omitted from partial update", () => {
    const parsed = UpdateCustomerDto.parse({ companyName: "Acme Traders" });
    assert.equal(parsed.gstNumber, undefined);
  });

  it("accepts and normalizes a valid non-empty gstNumber", () => {
    const parsed = UpdateCustomerDto.parse({
      gstNumber: " 29abcde1234f1z5 ",
    });
    assert.equal(parsed.gstNumber, "29ABCDE1234F1Z5");
  });

  it("rejects an invalid non-empty gstNumber", () => {
    const parsed = UpdateCustomerDto.safeParse({ gstNumber: "INVALID-GST" });
    assert.equal(parsed.success, false);
    if (!parsed.success) {
      assert.ok(
        parsed.error.issues.some((issue) => issue.path[0] === "gstNumber"),
      );
    }
  });

  it("rejects non-string gstNumber inputs without coercion", () => {
    for (const value of [[], ["29abcde1234f1z5"], 12345, { gst: "29abcde1234f1z5" }, false]) {
      const parsed = UpdateCustomerDto.safeParse({ gstNumber: value });
      assert.equal(parsed.success, false);
      if (!parsed.success) {
        assert.ok(
          parsed.error.issues.some(
            (issue) =>
              issue.path[0] === "gstNumber" && issue.code === "invalid_type",
          ),
        );
      }
    }
  });
});
