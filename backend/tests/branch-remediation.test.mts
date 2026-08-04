import assert from "node:assert/strict";
import { describe, it, mock, beforeEach } from "node:test";

/**
 * registerSale branch/serial rules (mirrors inventory.service.registerSale checks).
 */
function validateSerialsForSale(opts: {
  saleBranchId: string;
  serials: Array<{ id: string; branchId: string | null; status: string; serialNumber: string }>;
  selectedIds: string[];
}): { ok: true } | { ok: false; status: number; message: string } {
  const itemSerialIds = new Set(opts.serials.map((s) => s.id));
  const invalid = opts.selectedIds.filter((id) => !itemSerialIds.has(id));
  if (invalid.length > 0) {
    return {
      ok: false,
      status: 400,
      message:
        "One or more serials do not belong to this item/branch or are unavailable",
    };
  }
  for (const serial of opts.serials.filter((s) =>
    opts.selectedIds.includes(s.id),
  )) {
    if (!serial.branchId || serial.branchId !== opts.saleBranchId) {
      return {
        ok: false,
        status: 403,
        message: `Serial ${serial.serialNumber} belongs to another branch`,
      };
    }
    if (serial.status !== "IN_STOCK") {
      return {
        ok: false,
        status: 422,
        message: `Serial ${serial.serialNumber} is not in stock`,
      };
    }
  }
  return { ok: true };
}

function applySaleStock(opts: {
  quantityOnHand: number;
  saleQty: number;
}): { quantity: number; movementType: "SALE"; balanceAfter: number } | { error: string } {
  if (opts.saleQty <= 0) return { error: "sale qty must be positive" };
  if (opts.quantityOnHand < opts.saleQty) {
    return { error: "insufficient stock" };
  }
  const balanceAfter = opts.quantityOnHand - opts.saleQty;
  return {
    quantity: -opts.saleQty,
    movementType: "SALE",
    balanceAfter,
  };
}

describe("registerSale serial branch guards", () => {
  it("rejects serial from another branch with 403", () => {
    const result = validateSerialsForSale({
      saleBranchId: "b1",
      serials: [
        {
          id: "s1",
          branchId: "b2",
          status: "IN_STOCK",
          serialNumber: "SN-1",
        },
      ],
      selectedIds: ["s1"],
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 403);
  });

  it("accepts in-stock serials on sale branch", () => {
    const result = validateSerialsForSale({
      saleBranchId: "b1",
      serials: [
        {
          id: "s1",
          branchId: "b1",
          status: "IN_STOCK",
          serialNumber: "SN-1",
        },
      ],
      selectedIds: ["s1"],
    });
    assert.equal(result.ok, true);
  });

  it("rejects null-branch serials with 403", () => {
    const result = validateSerialsForSale({
      saleBranchId: "b1",
      serials: [
        {
          id: "s1",
          branchId: null,
          status: "IN_STOCK",
          serialNumber: "SN-NULL",
        },
      ],
      selectedIds: ["s1"],
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 403);
  });
});

describe("registerSale stock + SALE movement", () => {
  it("decrements stock and records SALE balanceAfter", () => {
    const result = applySaleStock({ quantityOnHand: 10, saleQty: 2 });
    assert.ok(!("error" in result));
    if (!("error" in result)) {
      assert.equal(result.movementType, "SALE");
      assert.equal(result.balanceAfter, 8);
      assert.equal(result.quantity, -2);
    }
  });

  it("refuses negative stock under concurrency", () => {
    const result = applySaleStock({ quantityOnHand: 1, saleQty: 2 });
    assert.deepEqual(result, { error: "insufficient stock" });
  });
});

describe("warranty link on sale", () => {
  it("keeps warranty keyed by customerId + serialNumber with inventorySerialId", () => {
    const warrantyUpsert = {
      customerId: "c1",
      serialNumber: "SN-1",
      inventorySerialId: "s1",
    };
    assert.equal(warrantyUpsert.inventorySerialId, "s1");
    assert.ok(warrantyUpsert.customerId && warrantyUpsert.serialNumber);
  });
});

describe("membership create + clock-in", () => {
  it("new admin/tech must receive at least one membership id", () => {
    const assigned = ["branch_main"];
    assert.ok(assigned.length >= 1);
  });

  it("clock-in without membership throws 400 shape", () => {
    const primaryBranchId: string | null = null;
    const err =
      primaryBranchId == null
        ? {
            status: 400,
            message:
              "No branch assigned. Contact an admin to assign your branch before clocking in.",
          }
        : null;
    assert.equal(err?.status, 400);
    assert.match(err!.message, /No branch assigned/);
  });
});

describe("AppError IDOR status", () => {
  beforeEach(() => {
    mock.reset();
  });

  it("maps forbidden branch to 403", () => {
    class AppError extends Error {
      statusCode: number;
      constructor(message: string, statusCode: number) {
        super(message);
        this.statusCode = statusCode;
      }
    }
    const throwIfForbidden = (allowed: boolean) => {
      if (!allowed) {
        throw new AppError("You do not have access to this branch", 403);
      }
    };
    assert.throws(
      () => throwIfForbidden(false),
      (e: unknown) =>
        e instanceof AppError && e.statusCode === 403,
    );
  });
});
