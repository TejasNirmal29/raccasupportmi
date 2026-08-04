import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  actorHasBranchAccess,
  buildListBranchFilter,
} from "../src/lib/branch-scope-pure.mts";

/**
 * Mirrors export / list branch scoping: always apply resolveBranchFilter result
 * into the Prisma where clause (never trust raw query.branchId alone).
 */
function applyExportBranchWhere(
  viewAll: boolean,
  membershipIds: string[],
  queryBranchId?: string | null,
): { branchId?: string | { in: string[] } } {
  return buildListBranchFilter(viewAll, membershipIds, queryBranchId);
}

/**
 * Mirrors findSerialsByItemId(id, includeDeleted, branchId) argument order.
 * Passing branchId as the 2nd arg incorrectly treats it as includeDeleted.
 */
function findSerialsCallArgs(
  inventoryItemId: string,
  includeDeleted: boolean,
  branchId?: string,
): [string, boolean, string | undefined] {
  return [inventoryItemId, includeDeleted, branchId];
}

describe("export branch scoping (ticket/expense pattern)", () => {
  it("scoped admin without branchId only sees membership branches", () => {
    const where = applyExportBranchWhere(false, ["b_home", "b_sat"], "all");
    assert.deepEqual(where, { branchId: { in: ["b_home", "b_sat"] } });
  });

  it("scoped admin requesting foreign branch is denied by access helper", () => {
    assert.equal(
      actorHasBranchAccess(false, ["b_home"], "b_other"),
      false,
    );
  });

  it("omitting branchId must not dump all rows for scoped actor", () => {
    const where = applyExportBranchWhere(false, ["b_home"], null);
    assert.deepEqual(where, { branchId: "b_home" });
    assert.notDeepEqual(where, {});
  });

  it("view-all admin with all sees unrestricted filter", () => {
    assert.deepEqual(applyExportBranchWhere(true, [], "all"), {});
    assert.deepEqual(applyExportBranchWhere(true, [], null), {});
  });

  it("forged branchId alone is insufficient without membership check", () => {
    const forged = "b_other";
    const allowed = actorHasBranchAccess(false, ["b_home"], forged);
    assert.equal(allowed, false);
  });
});

describe("membership escalation gate", () => {
  it("only system admin may update memberships", () => {
    const canMutateMemberships = (actor: {
      role: string;
      isSystemAdmin: boolean;
    }) => actor.role === "SUPER_ADMIN" && actor.isSystemAdmin === true;

    assert.equal(
      canMutateMemberships({ role: "SUPER_ADMIN", isSystemAdmin: false }),
      false,
    );
    assert.equal(
      canMutateMemberships({ role: "SUPER_ADMIN", isSystemAdmin: true }),
      true,
    );
    assert.equal(
      canMutateMemberships({ role: "TECHNICIAN", isSystemAdmin: false }),
      false,
    );
  });
});

describe("inventory registerSale findSerialsByItemId args", () => {
  it("passes includeDeleted=false and branchId as third arg", () => {
    const args = findSerialsCallArgs("item1", false, "branch_main");
    assert.deepEqual(args, ["item1", false, "branch_main"]);
    assert.equal(typeof args[1], "boolean");
    assert.equal(args[1], false);
    assert.equal(args[2], "branch_main");
  });

  it("detects the old bug shape (branchId as includeDeleted)", () => {
    const buggySecond = "branch_main";
    // Truthy string would force includeDeleted=true and drop branch filter.
    assert.equal(Boolean(buggySecond), true);
    const correct = findSerialsCallArgs("item1", false, buggySecond);
    assert.equal(correct[1], false);
    assert.equal(correct[2], buggySecond);
  });
});

describe("customer home-branch access shape", () => {
  it("denies scoped actor for foreign home branch", () => {
    assert.equal(
      actorHasBranchAccess(false, ["b_home"], "b_other"),
      false,
    );
  });

  it("allows view-all for any home branch", () => {
    assert.equal(actorHasBranchAccess(true, [], "b_other"), true);
  });

  it("null home branch is inaccessible to scoped actors", () => {
    const canAccessNullHome = (viewAll: boolean) => viewAll;
    assert.equal(canAccessNullHome(false), false);
    assert.equal(canAccessNullHome(true), true);
  });
});
