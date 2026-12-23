process.env.DATABASE_URL ??= "postgresql://localhost:5432/test";

import { describe, it } from "node:test";
import assert from "node:assert/strict";

const { mapCustomerPoToDcPrefill } = await import(
  "../src/modules/customer-pos/service.mts"
);
const { shippingFromDto } = await import(
  "../src/modules/delivery-challans/service.mts"
);

describe("Customer PO -> Delivery Challan contact & address propagation", () => {
  it("mapCustomerPoToDcPrefill carries primary contact phone, name, address, city, and gst", () => {
    const prefill = mapCustomerPoToDcPrefill({
      id: "po-1",
      poNumber: "PO-001",
      receivedDate: new Date("2026-01-10T00:00:00.000Z"),
      branchId: "branch-1",
      customerId: "cust-1",
      quotationId: null,
      customer: {
        companyName: "Acme Corp",
        address: "42 MG Road",
        city: "Bengaluru",
        pocName: "Priya",
        pocPhone: "9876543210",
        secondaryPocName: "Ravi",
        secondaryPocPhone: "9123456789",
        gstNumber: "29ABCDE1234F1Z5",
      },
      quotation: null,
      lines: [],
    });

    assert.equal(prefill.companyName, "Acme Corp");
    assert.equal(prefill.pocName, "Priya");
    assert.equal(prefill.pocPhone, "9876543210");
    assert.equal(prefill.address, "42 MG Road");
    assert.equal(prefill.city, "Bengaluru");
    assert.equal(prefill.gstNumber, "29ABCDE1234F1Z5");
  });

  it("shippingFromDto falls back to customer primary contact & address on create when omitted", () => {
    const dto = {
      customerId: "cust-1",
      challanDate: new Date("2026-01-11T00:00:00.000Z"),
      lineItems: [],
    } as Parameters<typeof shippingFromDto>[0];

    const out = shippingFromDto(dto, "create", {
      companyName: "Acme Corp",
      pocName: "Priya",
      pocPhone: "9876543210",
      address: "42 MG Road",
      city: "Bengaluru",
      gstNumber: "29ABCDE1234F1Z5",
    });

    assert.equal(out.shippingCompanyName, "Acme Corp");
    assert.equal(out.shippingContactName, "Priya");
    assert.equal(out.shippingPhone, "9876543210");
    assert.equal(out.shippingAddress, "42 MG Road");
    assert.equal(out.shippingCity, "Bengaluru");
    assert.equal(out.shippingGstNumber, "29ABCDE1234F1Z5");
  });

  it("shippingFromDto preserves explicit editable POC/phone overrides on create", () => {
    const dto = {
      customerId: "cust-1",
      challanDate: new Date("2026-01-11T00:00:00.000Z"),
      shippingContactName: "Site Engineer",
      shippingPhone: "9999988888",
      lineItems: [],
    } as Parameters<typeof shippingFromDto>[0];

    const out = shippingFromDto(dto, "create", {
      companyName: "Acme Corp",
      pocName: "Priya",
      pocPhone: "9876543210",
      address: "42 MG Road",
      city: "Bengaluru",
      gstNumber: "29ABCDE1234F1Z5",
    });

    assert.equal(out.shippingContactName, "Site Engineer");
    assert.equal(out.shippingPhone, "9999988888");
    assert.equal(out.shippingCompanyName, "Acme Corp");
  });
});
