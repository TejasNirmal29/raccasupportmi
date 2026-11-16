import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VendorPermanentDeleteDto, VendorPermanentDeletePreviewDto } from "../src/modules/purchase-orders/dto.mts";
import {
  confirmationMatchesVendorIds,
  hasVendorDeleteDependencies,
  sortVendorDeleteTargets,
  vendorDeleteConfirmation,
} from "../src/modules/purchase-orders/vendor-permanent-delete-policy.mts";

const targets = [
  { id: "cmwiyhd9v00bc07pb2n45smld", name: "Shri Guruji Rugnalaya" },
  { id: "cmwiy4atw00bb07pbik2luo8v", name: "Indo Globe Overseas" },
];

describe("safe permanent vendor deletion policy", () => {
  it("requires the exact selected IDs in stable order", () => {
    const confirmation = vendorDeleteConfirmation(targets);
    assert.equal(
      confirmation,
      "cmwiy4atw00bb07pbik2luo8v, cmwiyhd9v00bc07pb2n45smld",
    );
    assert.equal(confirmationMatchesVendorIds(targets, confirmation), true);
    assert.equal(confirmationMatchesVendorIds(targets, confirmation.toUpperCase()), false);
    assert.equal(confirmationMatchesVendorIds(targets, `${confirmation},`), false);
  });

  it("does not mutate targets while sorting confirmation order", () => {
    const unsorted = [...targets].reverse();
    const sorted = sortVendorDeleteTargets(unsorted);
    assert.deepEqual(sorted.map(({ id }) => id), [targets[1].id, targets[0].id]);
    assert.deepEqual(unsorted.map(({ id }) => id), [targets[1].id, targets[0].id]);
  });

  it("blocks deletion if any purchase, enquiry, or audit reference exists", () => {
    assert.equal(
      hasVendorDeleteDependencies({
        purchaseOrders: 0,
        purchaseEnquiries: 0,
        auditReferences: 0,
      }),
      false,
    );
    for (const key of ["purchaseOrders", "purchaseEnquiries", "auditReferences"] as const) {
      assert.equal(
        hasVendorDeleteDependencies({
          purchaseOrders: 0,
          purchaseEnquiries: 0,
          auditReferences: 0,
          [key]: 1,
        }),
        true,
        `${key} must block deletion`,
      );
    }
  });

  it("rejects duplicate IDs in preview and execution requests", () => {
    const duplicateTargets = [targets[0], targets[0]];
    assert.equal(
      VendorPermanentDeletePreviewDto.safeParse({ targets: duplicateTargets }).success,
      false,
    );
    assert.equal(
      VendorPermanentDeleteDto.safeParse({
        targets: duplicateTargets,
        confirmation: vendorDeleteConfirmation(duplicateTargets),
      }).success,
      false,
    );
  });

  it("requires a non-empty ID confirmation for execution", () => {
    assert.equal(
      VendorPermanentDeleteDto.safeParse({ targets, confirmation: "" }).success,
      false,
    );
    assert.equal(
      VendorPermanentDeleteDto.safeParse({
        targets,
        confirmation: vendorDeleteConfirmation(targets),
      }).success,
      true,
    );
  });
});
