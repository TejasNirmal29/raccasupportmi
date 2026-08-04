import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertAdminDepartmentRoleCompatible,
  DEPT_TO_ADMIN_ROLE,
  suggestedAdminRoleCode,
} from "../src/lib/department-role-map.mts";
import { AppError } from "../src/middlewares/error.middleware.mts";

describe("department → role map", () => {
  it("suggests matching admin role for chart departments", () => {
    assert.equal(suggestedAdminRoleCode("SALES"), "SALES");
    assert.equal(suggestedAdminRoleCode("HR_ACCOUNTS_FINANCE"), "HR_FINANCE");
    assert.equal(suggestedAdminRoleCode("UNKNOWN"), null);
  });

  it("blocks mismatched team role", () => {
    assert.throws(
      () =>
        assertAdminDepartmentRoleCompatible({
          departmentCode: "SALES",
          orgRoleCode: "SERVICE",
        }),
      (err) => err instanceof AppError && err.statusCode === 400,
    );
  });

  it("requires department for team roles", () => {
    assert.throws(
      () =>
        assertAdminDepartmentRoleCompatible({
          departmentCode: null,
          orgRoleCode: "PROCUREMENT",
        }),
      (err) => err instanceof AppError,
    );
  });

  it("allows matching team role and leadership without match", () => {
    assert.doesNotThrow(() =>
      assertAdminDepartmentRoleCompatible({
        departmentCode: "LOGISTICS",
        orgRoleCode: DEPT_TO_ADMIN_ROLE.LOGISTICS,
      }),
    );
    assert.doesNotThrow(() =>
      assertAdminDepartmentRoleCompatible({
        departmentCode: "SALES",
        orgRoleCode: "BRANCH_HEAD",
      }),
    );
    assert.doesNotThrow(() =>
      assertAdminDepartmentRoleCompatible({
        departmentCode: null,
        orgRoleCode: "SUPER_ADMIN",
      }),
    );
  });
});
