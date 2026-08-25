/**
 * Maps org-chart departments → default OrgRole codes.
 * Team roles require a matching department; leadership roles do not.
 */
import { AppError } from "@/middlewares/error.middleware.mts";

/** Chart department code → default ADMIN org-role code */
export const DEPT_TO_ADMIN_ROLE: Readonly<Record<string, string>> = {
  SERVICE: "SERVICE",
  SALES: "SALES",
  PROCUREMENT: "PROCUREMENT",
  LOGISTICS: "LOGISTICS",
  HR_ACCOUNTS_FINANCE: "HR_FINANCE",
};

/** Chart department code → default TECHNICIAN org-role code */
export const DEPT_TO_TECH_ROLE: Readonly<Record<string, string>> = {
  SERVICE: "TECH_SERVICE",
  SALES: "TECH_SALES",
  PROCUREMENT: "TECH_PROCUREMENT",
  LOGISTICS: "TECH_LOGISTICS",
  HR_ACCOUNTS_FINANCE: "TECH_HR_FINANCE",
};

/** Department-team roles that must match the assigned department. */
export const ADMIN_TEAM_ROLE_CODES: ReadonlySet<string> = new Set(
  Object.values(DEPT_TO_ADMIN_ROLE),
);

export const TECH_TEAM_ROLE_CODES: ReadonlySet<string> = new Set(
  Object.values(DEPT_TO_TECH_ROLE),
);

/** Leadership / cross-dept roles — department optional, no match required. */
export const ADMIN_LEADERSHIP_ROLE_CODES: ReadonlySet<string> = new Set([
  "SITE_SUPERVISOR",
  "BRANCH_HEAD",
  "DEPT_HEAD",
  "SUPER_ADMIN",
]);

export const TECH_LEADERSHIP_ROLE_CODES: ReadonlySet<string> = new Set([
  "TECH_SITE_SUPERVISOR",
  "TECH_BRANCH_HEAD",
  "TECH_DEPT_HEAD",
  "TECH_LEAD",
  "TECH_FIELD",
  "TECH_QUOTES",
]);

export function suggestedAdminRoleCode(
  departmentCode: string | null | undefined,
): string | null {
  if (!departmentCode) return null;
  return DEPT_TO_ADMIN_ROLE[departmentCode] ?? null;
}

export function suggestedTechRoleCode(
  departmentCode: string | null | undefined,
): string | null {
  if (!departmentCode) return null;
  return DEPT_TO_TECH_ROLE[departmentCode] ?? null;
}

/**
 * Enforce department ↔ team-role alignment for admins.
 * - Team role (Service/Sales/…) → department required and must map to that role
 * - Leadership / custom roles → no department constraint
 * - Clearing role or department alone is fine
 */
export function assertAdminDepartmentRoleCompatible(opts: {
  departmentCode: string | null | undefined;
  orgRoleCode: string | null | undefined;
}): void {
  const dept = opts.departmentCode ?? null;
  const role = opts.orgRoleCode ?? null;
  if (!role) return;

  if (!ADMIN_TEAM_ROLE_CODES.has(role)) return;

  if (!dept) {
    throw new AppError(
      `Role "${role}" requires a matching department (Service, Sales, Procurement, Logistics, or HR / Accounts / Finance)`,
      400,
    );
  }

  const expected = DEPT_TO_ADMIN_ROLE[dept];
  if (!expected) {
    throw new AppError(
      `Department "${dept}" is not a chart team department — pick a chart department before assigning team role "${role}"`,
      400,
    );
  }

  if (expected !== role) {
    throw new AppError(
      `Department "${dept}" maps to role "${expected}", not "${role}". Use the matching team role, or a leadership role (Site Supervisor / Branch Head / Dept Head / Super Admin).`,
      400,
    );
  }
}

export function isAdminDepartmentRoleCompatible(opts: {
  departmentCode: string | null | undefined;
  orgRoleCode: string | null | undefined;
}): boolean {
  try {
    assertAdminDepartmentRoleCompatible(opts);
    return true;
  } catch {
    return false;
  }
}
