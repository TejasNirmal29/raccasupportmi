import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  actorHasBranchAccess,
  buildListBranchFilter,
} from "../src/lib/branch-scope-pure.mts";

describe("buildListBranchFilter", () => {
  it("returns concrete branch when requested", () => {
    assert.deepEqual(
      buildListBranchFilter(true, ["a", "b"], "a"),
      { branchId: "a" },
    );
  });

  it("returns empty filter for view-all + all", () => {
    assert.deepEqual(buildListBranchFilter(true, ["a"], "all"), {});
    assert.deepEqual(buildListBranchFilter(true, ["a"], null), {});
  });

  it("scopes non-view-all to memberships", () => {
    assert.deepEqual(buildListBranchFilter(false, ["a", "b"], "all"), {
      branchId: { in: ["a", "b"] },
    });
    assert.deepEqual(buildListBranchFilter(false, ["a"], "all"), {
      branchId: "a",
    });
  });

  it("returns empty-in filter when no memberships", () => {
    assert.deepEqual(buildListBranchFilter(false, [], "all"), {
      branchId: { in: [] },
    });
  });
});

describe("actorHasBranchAccess", () => {
  it("allows view-all for any branch", () => {
    assert.equal(actorHasBranchAccess(true, [], "x"), true);
  });

  it("allows membership hit and forbids miss", () => {
    assert.equal(actorHasBranchAccess(false, ["a", "b"], "a"), true);
    assert.equal(actorHasBranchAccess(false, ["a", "b"], "z"), false);
  });
});

describe("IDOR mutate guard shape", () => {
  it("foreign branch is denied without view-all", () => {
    const actorBranches = ["branch_home"];
    const foreignTicketBranch = "branch_other";
    assert.equal(
      actorHasBranchAccess(false, actorBranches, foreignTicketBranch),
      false,
    );
  });
});
