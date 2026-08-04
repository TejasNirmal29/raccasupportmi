/**
 * Frontend mirror of backend/src/lib/department-role-map.mts
 * Keep codes in sync with the org-chart seed.
 */

export const DEPT_TO_ADMIN_ROLE = {
  SERVICE: "SERVICE",
  SALES: "SALES",
  PROCUREMENT: "PROCUREMENT",
  LOGISTICS: "LOGISTICS",
  HR_ACCOUNTS_FINANCE: "HR_FINANCE",
};

export const DEPT_TO_TECH_ROLE = {
  SERVICE: "TECH_SERVICE",
  SALES: "TECH_SALES",
  PROCUREMENT: "TECH_PROCUREMENT",
  LOGISTICS: "TECH_LOGISTICS",
  HR_ACCOUNTS_FINANCE: "TECH_HR_FINANCE",
};

export const ADMIN_TEAM_ROLE_CODES = new Set(Object.values(DEPT_TO_ADMIN_ROLE));

export const ADMIN_LEADERSHIP_ROLE_CODES = new Set([
  "SITE_SUPERVISOR",
  "BRANCH_HEAD",
  "DEPT_HEAD",
  "SUPER_ADMIN",
]);

export function suggestedAdminRoleCode(departmentCode) {
  if (!departmentCode) return null;
  return DEPT_TO_ADMIN_ROLE[departmentCode] ?? null;
}

/**
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function checkAdminDepartmentRole(departmentCode, orgRoleCode) {
  if (!orgRoleCode) return { ok: true };
  if (!ADMIN_TEAM_ROLE_CODES.has(orgRoleCode)) return { ok: true };

  if (!departmentCode) {
    return {
      ok: false,
      message:
        "This team role needs a matching department (Service, Sales, Procurement, Logistics, or HR / Accounts / Finance).",
    };
  }

  const expected = DEPT_TO_ADMIN_ROLE[departmentCode];
  if (!expected) {
    return {
      ok: false,
      message:
        "Pick a chart team department before assigning this team role.",
    };
  }

  if (expected !== orgRoleCode) {
    return {
      ok: false,
      message: `Department maps to “${expected}”, not “${orgRoleCode}”. Use the matching team role, or a leadership role.`,
    };
  }

  return { ok: true };
}

/** Whether a role option should be selectable for the given department. */
export function isAdminRoleAllowedForDepartment(departmentCode, roleCode) {
  if (!roleCode) return true;
  if (!ADMIN_TEAM_ROLE_CODES.has(roleCode)) return true;
  if (!departmentCode) return false;
  return DEPT_TO_ADMIN_ROLE[departmentCode] === roleCode;
}
