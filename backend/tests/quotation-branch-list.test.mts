import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Mirrors quotation list merge: strip raw query.branchId before applying
 * resolveBranchFilter result, otherwise "all" becomes a literal Prisma filter.
 */
function mergeQuotationListBranch(
  queryBranchId: string | undefined,
  resolved: { branchId?: string | { in: string[] } } | Record<string, never>,
): { branchId?: string | { in: string[] } } {
  void queryBranchId; // stripped by caller — must not appear in where
  return "branchId" in resolved
    ? { branchId: resolved.branchId as string | { in: string[] } }
    : {};
}

describe("quotation list branchId=all must not hit Prisma", () => {
  it("drops literal all when view-all resolves to empty filter", () => {
    const where = mergeQuotationListBranch("all", {});
    assert.deepEqual(where, {});
    assert.notEqual((where as { branchId?: string }).branchId, "all");
  });

  it("keeps concrete resolved branch", () => {
    const where = mergeQuotationListBranch("all", { branchId: "b1" });
    assert.deepEqual(where, { branchId: "b1" });
  });

  it("keeps membership in-filter", () => {
    const where = mergeQuotationListBranch("all", {
      branchId: { in: ["b1", "b2"] },
    });
    assert.deepEqual(where, { branchId: { in: ["b1", "b2"] } });
  });
});
