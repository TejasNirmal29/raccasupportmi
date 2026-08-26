// src/lib/module-permissions.mts
//
// Unified RBAC: OrgRole (group) + ActorPermissionOverride (per person).
// Technicians are self-scoped and only receive TECH_ALLOWED_MODULES.

import { AppModule, OrgRoleAudience } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

export type ModuleAction = "view" | "create" | "edit" | "approve" | "delete";

export const ALL_MODULES = Object.values(AppModule) as AppModule[];

/** Modules technicians may ever hold (portal + clamp). Inventory is opt-in via role. */
export const TECH_ALLOWED_MODULES: ReadonlySet<AppModule> = new Set([
  AppModule.TICKETS,
  AppModule.WARRANTY,
  AppModule.QUOTATIONS,
  AppModule.EXPENSES,
  AppModule.REMINDERS,
  AppModule.PERFORMANCE,
  AppModule.LEAVE,
  AppModule.ATTENDANCE,
  AppModule.CUSTOMERS,
  AppModule.INVENTORY,
  AppModule.DELIVERY_CHALLANS,
]);

/**
 * Modules granted when a technician has no org role.
 * Inventory is intentionally excluded — grant via Logistics / leadership roles.
 */
export const TECH_DEFAULT_MODULES: ReadonlySet<AppModule> = new Set(
  [...TECH_ALLOWED_MODULES].filter((m) => m !== AppModule.INVENTORY),
);
export type ModuleGrant = {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canDelete: boolean;
};

export type ModulePermissionsMap = Record<AppModule, ModuleGrant>;

export type ResolvedPermissions = {
  grants: ModulePermissionsMap;
  orgRoleId: string | null;
  orgRoleCode: string | null;
  orgRoleName: string | null;
  audience: OrgRoleAudience | null;
  /** Technicians always true — data APIs must filter to self. */
  selfScoped: boolean;
  overridesApplied: number;
};

const EMPTY_GRANT: ModuleGrant = {
  canView: false,
  canCreate: false,
  canEdit: false,
  canApprove: false,
  canDelete: false,
};

const FULL_GRANT_NO_DELETE: ModuleGrant = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canApprove: true,
  canDelete: false,
};

function grant(actions: ModuleAction[]): ModuleGrant {
  return {
    canView: actions.includes("view"),
    canCreate: actions.includes("create"),
    canEdit: actions.includes("edit"),
    canApprove: actions.includes("approve"),
    canDelete: false,
  };
}

function emptyMap(): ModulePermissionsMap {
  return Object.fromEntries(
    ALL_MODULES.map((m) => [m, { ...EMPTY_GRANT }]),
  ) as ModulePermissionsMap;
}

export function fullPermissionsMap(): ModulePermissionsMap {
  return Object.fromEntries(
    ALL_MODULES.map((m) => [
      m,
      {
        canView: true,
        canCreate: true,
        canEdit: true,
        canApprove: true,
        canDelete: true,
      },
    ]),
  ) as ModulePermissionsMap;
}

export function stripDeleteGrants(g: ModuleGrant): ModuleGrant {
  return { ...g, canDelete: false };
}

export function normalizePermissionRow(
  row: Partial<ModuleGrant> & { module: AppModule },
): ModuleGrant & { module: AppModule } {
  const canView = Boolean(row.canView);
  const canCreate = Boolean(row.canCreate);
  const canEdit = Boolean(row.canEdit);
  const canApprove = Boolean(row.canApprove);
  return {
    module: row.module,
    canView: canView || canCreate || canEdit || canApprove,
    canCreate,
    canEdit,
    canApprove,
    canDelete: false,
  };
}

function applyOverride(
  base: ModuleGrant,
  ov: {
    denyModule: boolean;
    canView: boolean | null;
    canCreate: boolean | null;
    canEdit: boolean | null;
    canApprove: boolean | null;
  },
): ModuleGrant {
  if (ov.denyModule) return { ...EMPTY_GRANT };
  const next: ModuleGrant = {
    canView: ov.canView ?? base.canView,
    canCreate: ov.canCreate ?? base.canCreate,
    canEdit: ov.canEdit ?? base.canEdit,
    canApprove: ov.canApprove ?? base.canApprove,
    canDelete: false,
  };
  if (next.canCreate || next.canEdit || next.canApprove) next.canView = true;
  return next;
}

function clampForTechnician(map: ModulePermissionsMap): ModulePermissionsMap {
  const out = emptyMap();
  for (const m of TECH_ALLOWED_MODULES) {
    out[m] = stripDeleteGrants(map[m] ?? EMPTY_GRANT);
  }
  return out;
}

export type ChartRoleCode =
  // Admin portal
  | "SERVICE"
  | "SALES"
  | "PROCUREMENT"
  | "LOGISTICS"
  | "HR_FINANCE"
  | "SITE_SUPERVISOR"
  | "BRANCH_HEAD"
  | "DEPT_HEAD"
  | "SUPER_ADMIN"
  // Technician portal (mirrors admin functions, self-scoped + TECH_ALLOWED only)
  | "TECH_FIELD"
  | "TECH_SERVICE"
  | "TECH_SALES"
  | "TECH_QUOTES"
  | "TECH_PROCUREMENT"
  | "TECH_LOGISTICS"
  | "TECH_HR_FINANCE"
  | "TECH_SITE_SUPERVISOR"
  | "TECH_BRANCH_HEAD"
  | "TECH_DEPT_HEAD"
  | "TECH_LEAD";

export const MODULE_GROUPS: {
  key: string;
  label: string;
  modules: AppModule[];
  hint?: string;
  audiences?: OrgRoleAudience[];
}[] = [
  {
    key: "service",
    label: "Service Team",
    modules: [AppModule.TICKETS, AppModule.WARRANTY],
    hint: "Add / All tickets + Warranty",
    audiences: [
      OrgRoleAudience.ADMIN,
      OrgRoleAudience.TECHNICIAN,
      OrgRoleAudience.BOTH,
    ],
  },
  {
    key: "sales_procurement",
    label: "Sales & Procurement",
    modules: [
      AppModule.QUOTATIONS,
      AppModule.CUSTOMER_POS,
      AppModule.PURCHASE_ENQUIRY,
      AppModule.PURCHASE_ORDERS,
      AppModule.DELIVERY_CHALLANS,
    ],
    hint: "Sales = Quotes + Customer PO + Delivery Challans. Procurement = Vendor enquiry + Vendor POs. Technicians can be granted Delivery Challans.",
    audiences: [
      OrgRoleAudience.ADMIN,
      OrgRoleAudience.TECHNICIAN,
      OrgRoleAudience.BOTH,
    ],
  },
  {
    key: "logistics",
    label: "Logistics",
    modules: [AppModule.INVENTORY, AppModule.EXPENSES, AppModule.DELIVERY_CHALLANS],
    hint: "Inventory + Delivery Challans + Expenses. Inventory for technicians is opt-in via role (branch/company scoped).",
    audiences: [
      OrgRoleAudience.ADMIN,
      OrgRoleAudience.TECHNICIAN,
      OrgRoleAudience.BOTH,
    ],
  },
  {
    key: "hr",
    label: "HR, Accounts & Finance",
    modules: [AppModule.ATTENDANCE, AppModule.LEAVE],
    audiences: [
      OrgRoleAudience.ADMIN,
      OrgRoleAudience.TECHNICIAN,
      OrgRoleAudience.BOTH,
    ],
  },
  {
    key: "profile",
    label: "Profile (All)",
    modules: [AppModule.REMINDERS],
    hint: "Reminders for everyone. Personal profile settings are always available.",
    audiences: [
      OrgRoleAudience.ADMIN,
      OrgRoleAudience.TECHNICIAN,
      OrgRoleAudience.BOTH,
    ],
  },
  {
    key: "tech_ops",
    label: "Field / Technician extras",
    modules: [AppModule.QUOTATIONS, AppModule.CUSTOMERS, AppModule.PERFORMANCE],
    hint: "Technicians are self-scoped. Quotes/customers only when role grants them.",
    audiences: [OrgRoleAudience.TECHNICIAN, OrgRoleAudience.BOTH],
  },
  {
    key: "setup",
    label: "General Set-Up",
    modules: [
      AppModule.BRANCHES,
      AppModule.CUSTOMERS,
      AppModule.VENDORS,
      AppModule.TECHNICIANS,
      AppModule.DEPARTMENTS,
      AppModule.ROLES,
      AppModule.SETTINGS,
    ],
    hint: "Super Admin, Site Supervisor, Branch Head, Dept Head only",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.BOTH],
  },
  {
    key: "overview",
    label: "Company Overview",
    modules: [AppModule.PERFORMANCE],
    hint: "Branch + company KPIs (tickets, quotes, POs, inventory, etc.)",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.BOTH],
  },
  {
    key: "audit",
    label: "Audit",
    modules: [AppModule.AUDIT],
    hint: "Super Admin, Site Supervisor, Branch Head only (not Dept Head)",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.BOTH],
  },
];

const SETUP_VIEW = grant(["view"]);
const SETUP_MANAGE = grant(["view", "create", "edit"]);

/** General Set-Up + overview shared by Site Supervisor / Branch Head / Dept Head */
const MANAGEMENT_SETUP: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.BRANCHES]: SETUP_MANAGE,
  [AppModule.CUSTOMERS]: SETUP_MANAGE,
  [AppModule.VENDORS]: SETUP_MANAGE,
  [AppModule.TECHNICIANS]: SETUP_MANAGE,
  [AppModule.DEPARTMENTS]: SETUP_MANAGE,
  [AppModule.ROLES]: SETUP_VIEW,
  [AppModule.SETTINGS]: SETUP_MANAGE,
  [AppModule.PERFORMANCE]: grant(["view"]),
  [AppModule.EXPENSES]: grant(["view", "approve"]),
  [AppModule.REMINDERS]: grant(["view", "create", "edit"]),
};

/** Audit — Super Admin + Site Supervisor + Branch Head only (chart). */
const WITH_AUDIT: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.AUDIT]: grant(["view"]),
};

/** Reminders for every chart role (Profile / All). */
const WITH_REMINDERS: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.REMINDERS]: grant(["view", "create", "edit"]),
};

/** Shared field baseline for technician roles (always self-scoped at resolve). */
const TECH_CORE: Partial<Record<AppModule, ModuleGrant>> = {
  ...WITH_REMINDERS,
  [AppModule.LEAVE]: grant(["view", "create"]),
  [AppModule.ATTENDANCE]: grant(["view"]),
};

/** Field leadership — broad tech portal, still self-scoped. */
const TECH_LEADERSHIP: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.TICKETS]: grant(["view", "create", "edit"]),
  [AppModule.WARRANTY]: grant(["view", "create", "edit"]),
  [AppModule.QUOTATIONS]: grant(["view", "create", "edit"]),
  [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
  [AppModule.CUSTOMERS]: grant(["view", "create", "edit"]),
  [AppModule.INVENTORY]: grant(["view", "create", "edit"]),
  [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit", "approve"]),
  [AppModule.PERFORMANCE]: grant(["view"]),
  ...TECH_CORE,
};

export const CHART_ROLE_GRANTS: Record<
  ChartRoleCode,
  Partial<Record<AppModule, ModuleGrant>>
> = {
  // ── Admin — Table 2 “Default Roles as per Departments” ─────────────────────
  /** Service Team: Tickets, Warranty, Inventory, Expenses, Reminders */
  SERVICE: {
    [AppModule.TICKETS]: grant(["view", "create", "edit"]),
    [AppModule.WARRANTY]: grant(["view", "create", "edit"]),
    [AppModule.INVENTORY]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...WITH_REMINDERS,
  },
  /** Sales: Quotes, Customer PO upload, Expenses, Reminders */
  SALES: {
    [AppModule.QUOTATIONS]: grant(["view", "create", "edit"]),
    [AppModule.CUSTOMER_POS]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...WITH_REMINDERS,
  },
  /** Procurement: Vendor enquiry, Vendor POs, Expenses, Reminders */
  PROCUREMENT: {
    [AppModule.PURCHASE_ENQUIRY]: grant(["view", "create", "edit"]),
    [AppModule.PURCHASE_ORDERS]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...WITH_REMINDERS,
  },
  /** Logistics: Inventory, Expenses, Reminders */
  LOGISTICS: {
    [AppModule.INVENTORY]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...WITH_REMINDERS,
  },
  /** HR / Accounts / Finance: Attendance, Leave, Expenses, Inventory, POs, Reminders */
  HR_FINANCE: {
    [AppModule.ATTENDANCE]: grant(["view", "edit"]),
    [AppModule.LEAVE]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "approve"]),
    [AppModule.INVENTORY]: grant(["view"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view"]),
    [AppModule.PURCHASE_ORDERS]: grant(["view"]),
    ...WITH_REMINDERS,
  },
  /** Site Supervisor — General Set-Up + Overview + Audit */
  SITE_SUPERVISOR: {
    ...MANAGEMENT_SETUP,
    ...WITH_AUDIT,
  },
  /** Branch Head — General Set-Up + Overview + Audit */
  BRANCH_HEAD: {
    ...MANAGEMENT_SETUP,
    ...WITH_AUDIT,
  },
  /** Dept Head — General Set-Up + Overview (no Audit per chart) */
  DEPT_HEAD: {
    ...MANAGEMENT_SETUP,
  },
  SUPER_ADMIN: Object.fromEntries(
    ALL_MODULES.map((m) => [m, { ...FULL_GRANT_NO_DELETE }]),
  ) as Record<AppModule, ModuleGrant>,

  // ── Technician mirrors (self-scoped; TECH_ALLOWED clamp) ───────────────────
  /** General field tech */
  TECH_FIELD: {
    [AppModule.TICKETS]: grant(["view", "create", "edit"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...TECH_CORE,
  },
  /** Service Team (Field): Tickets, Warranty, Inventory view, Expenses, Reminders */
  TECH_SERVICE: {
    [AppModule.TICKETS]: grant(["view", "create", "edit"]),
    [AppModule.WARRANTY]: grant(["view", "create", "edit"]),
    [AppModule.INVENTORY]: grant(["view"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...TECH_CORE,
  },
  /** Sales (Field): Quotes + Delivery Challans + Expenses + Reminders */
  TECH_SALES: {
    [AppModule.QUOTATIONS]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    [AppModule.CUSTOMERS]: grant(["view"]),
    ...TECH_CORE,
  },
  /** Legacy alias of TECH_SALES */
  TECH_QUOTES: {
    [AppModule.QUOTATIONS]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit"]),
    [AppModule.TICKETS]: grant(["view", "create", "edit"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    [AppModule.CUSTOMERS]: grant(["view"]),
    ...TECH_CORE,
  },
  /** Procurement (Field): expenses / leave support only (no vendor admin modules) */
  TECH_PROCUREMENT: {
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    [AppModule.TICKETS]: grant(["view", "create", "edit"]),
    ...TECH_CORE,
  },
  /** Logistics (Field): Inventory + Delivery Challans + Expenses */
  TECH_LOGISTICS: {
    [AppModule.INVENTORY]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    [AppModule.TICKETS]: grant(["view", "create", "edit"]),
    ...TECH_CORE,
  },
  /** HR / Finance (Field): Leave, Attendance view, Expenses */
  TECH_HR_FINANCE: {
    [AppModule.LEAVE]: grant(["view", "create"]),
    [AppModule.ATTENDANCE]: grant(["view"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    ...WITH_REMINDERS,
  },
  TECH_SITE_SUPERVISOR: { ...TECH_LEADERSHIP },
  TECH_BRANCH_HEAD: { ...TECH_LEADERSHIP },
  TECH_DEPT_HEAD: { ...TECH_LEADERSHIP },
  TECH_LEAD: { ...TECH_LEADERSHIP },
};

export const CHART_DEPARTMENTS: { code: string; name: string }[] = [
  { code: "SERVICE", name: "Service" },
  { code: "SALES", name: "Sales" },
  { code: "PROCUREMENT", name: "Procurement" },
  { code: "LOGISTICS", name: "Logistics" },
  { code: "HR_ACCOUNTS_FINANCE", name: "HR / Accounts / Finance" },
];

export const CHART_ORG_ROLES: {
  code: ChartRoleCode;
  name: string;
  isSystem: boolean;
  audience: OrgRoleAudience;
  description: string;
}[] = [
  // Admin
  {
    code: "SERVICE",
    name: "Service",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description:
      "Admin · Service Team — Tickets, Warranty, Inventory, Expenses, Reminders",
  },
  {
    code: "SALES",
    name: "Sales",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description:
      "Admin · Quotes + Customer PO + Delivery Challans, Expenses, Reminders",
  },
  {
    code: "PROCUREMENT",
    name: "Procurement",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description:
      "Admin · Vendor enquiry + Vendor POs, Expenses, Reminders",
  },
  {
    code: "LOGISTICS",
    name: "Logistics",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description: "Admin · Inventory + Delivery Challans, Expenses, Reminders",
  },
  {
    code: "HR_FINANCE",
    name: "HR / Finance",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description:
      "Admin · Attendance, Leave, Expenses, Inventory/PO visibility, Reminders",
  },
  {
    code: "SITE_SUPERVISOR",
    name: "Site Supervisor",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description: "Admin · General Set-Up + Performance + Audit",
  },
  {
    code: "BRANCH_HEAD",
    name: "Branch Head",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description: "Admin · General Set-Up + Performance + Audit",
  },
  {
    code: "DEPT_HEAD",
    name: "Dept Head",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description: "Admin · General Set-Up + Performance (no Audit)",
  },
  {
    code: "SUPER_ADMIN",
    name: "Super Admin",
    isSystem: true,
    audience: OrgRoleAudience.ADMIN,
    description:
      "Admin · All modules — deletions require System Admin flag only",
  },
  // Technician
  {
    code: "TECH_FIELD",
    name: "Field Technician",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Tickets, Expenses, Leave, Reminders — self-scoped",
  },
  {
    code: "TECH_SERVICE",
    name: "Service (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description:
      "Tech · Tickets, Warranty, Inventory view, Expenses, Reminders — self-scoped",
  },
  {
    code: "TECH_SALES",
    name: "Sales (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Quotes + Delivery Challans, Expenses, Reminders — self-scoped",
  },
  {
    code: "TECH_QUOTES",
    name: "Technician + Quotes",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Legacy Sales field alias — self-scoped",
  },
  {
    code: "TECH_PROCUREMENT",
    name: "Procurement (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description:
      "Tech · Field support — vendor modules stay admin — self-scoped",
  },
  {
    code: "TECH_LOGISTICS",
    name: "Logistics (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description:
      "Tech · Inventory + Delivery Challans + Expenses — branch/company via membership",
  },
  {
    code: "TECH_HR_FINANCE",
    name: "HR / Finance (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Leave, Attendance view, Expenses — self-scoped",
  },
  {
    code: "TECH_SITE_SUPERVISOR",
    name: "Site Supervisor (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Broad field leadership incl. inventory — self-scoped",
  },
  {
    code: "TECH_BRANCH_HEAD",
    name: "Branch Head (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Branch field leadership incl. inventory — self-scoped",
  },
  {
    code: "TECH_DEPT_HEAD",
    name: "Dept Head (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Department field leadership incl. inventory — self-scoped",
  },
  {
    code: "TECH_LEAD",
    name: "Technician Lead",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description: "Tech · Senior field (same as Site Supervisor Field)",
  },
];

export const MODULE_LABELS: Record<AppModule, string> = {
  [AppModule.TICKETS]: "Tickets",
  [AppModule.WARRANTY]: "Warranty",
  [AppModule.QUOTATIONS]: "Quotes",
  [AppModule.PURCHASE_ENQUIRY]: "Purchase Enquiry",
  [AppModule.PURCHASE_ORDERS]: "Purchase Orders",
  [AppModule.CUSTOMER_POS]: "Customer POs",
  [AppModule.DELIVERY_CHALLANS]: "Delivery Challans",
  [AppModule.INVENTORY]: "Inventory",
  [AppModule.EXPENSES]: "Expenses",
  [AppModule.ATTENDANCE]: "Attendance",
  [AppModule.LEAVE]: "Leave",
  [AppModule.BRANCHES]: "Branches",
  [AppModule.VENDORS]: "Vendors",
  [AppModule.CUSTOMERS]: "Customers",
  [AppModule.TECHNICIANS]: "Technicians / Employees",
  [AppModule.DEPARTMENTS]: "Department",
  [AppModule.ROLES]: "Roles and Permissions",
  [AppModule.PERFORMANCE]: "Performance",
  [AppModule.AUDIT]: "Audit",
  [AppModule.SETTINGS]: "Categories",
  [AppModule.REMINDERS]: "Reminders",
};

function actionToField(action: ModuleAction): keyof ModuleGrant {
  switch (action) {
    case "view":
      return "canView";
    case "create":
      return "canCreate";
    case "edit":
      return "canEdit";
    case "approve":
      return "canApprove";
    case "delete":
      return "canDelete";
  }
}

export function hasModulePermission(
  perms: ModulePermissionsMap | Partial<Record<AppModule, ModuleGrant>>,
  module: AppModule,
  action: ModuleAction,
): boolean {
  if (action === "delete") return false;
  const g = perms[module];
  if (!g) return false;
  return Boolean(g[actionToField(action)]);
}

type RolePermRow = {
  module: AppModule;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canDelete: boolean;
};

type OverrideRow = {
  module: AppModule;
  denyModule: boolean;
  canView: boolean | null;
  canCreate: boolean | null;
  canEdit: boolean | null;
  canApprove: boolean | null;
};

function mergeRoleAndOverrides(
  rolePerms: RolePermRow[],
  overrides: OverrideRow[],
): { map: ModulePermissionsMap; overridesApplied: number } {
  const map = emptyMap();
  for (const p of rolePerms) {
    map[p.module] = stripDeleteGrants({
      canView: p.canView,
      canCreate: p.canCreate,
      canEdit: p.canEdit,
      canApprove: p.canApprove,
      canDelete: false,
    });
  }
  let overridesApplied = 0;
  for (const ov of overrides) {
    map[ov.module] = applyOverride(map[ov.module] ?? EMPTY_GRANT, ov);
    overridesApplied += 1;
  }
  return { map, overridesApplied };
}

export async function resolveUserPermissions(
  userId: string,
): Promise<ResolvedPermissions> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isSystemAdmin: true,
      orgRoleId: true,
      orgRole: {
        select: {
          id: true,
          code: true,
          name: true,
          audience: true,
          isActive: true,
          permissions: {
            select: {
              module: true,
              canView: true,
              canCreate: true,
              canEdit: true,
              canApprove: true,
              canDelete: true,
            },
          },
        },
      },
      permissionOverrides: {
        select: {
          module: true,
          denyModule: true,
          canView: true,
          canCreate: true,
          canEdit: true,
          canApprove: true,
        },
      },
    },
  });

  if (!user) {
    return {
      grants: emptyMap(),
      orgRoleId: null,
      orgRoleCode: null,
      orgRoleName: null,
      audience: null,
      selfScoped: false,
      overridesApplied: 0,
    };
  }

  // System admins get full access including delete.
  if (user.isSystemAdmin) {
    const base = fullPermissionsMap();
    let overridesApplied = 0;
    for (const ov of user.permissionOverrides) {
      base[ov.module] = applyOverride(base[ov.module], ov);
      if (!ov.denyModule) {
        base[ov.module] = { ...base[ov.module], canDelete: true };
      }
      overridesApplied += 1;
    }
    return {
      grants: base,
      orgRoleId: user.orgRoleId,
      orgRoleCode: user.orgRole?.code ?? null,
      orgRoleName: user.orgRole?.name ?? null,
      audience: user.orgRole?.audience ?? OrgRoleAudience.ADMIN,
      selfScoped: false,
      overridesApplied,
    };
  }

  // Super Admin with no org role → full portal defaults (no delete).
  // Assigning an org role specializes/restricts access.
  if (!user.orgRoleId || !user.orgRole) {
    const base = Object.fromEntries(
      ALL_MODULES.map((m) => [m, { ...FULL_GRANT_NO_DELETE }]),
    ) as ModulePermissionsMap;
    let overridesApplied = 0;
    for (const ov of user.permissionOverrides) {
      base[ov.module] = applyOverride(base[ov.module], ov);
      overridesApplied += 1;
    }
    return {
      grants: base,
      orgRoleId: null,
      orgRoleCode: null,
      orgRoleName: null,
      audience: null,
      selfScoped: false,
      overridesApplied,
    };
  }

  if (!user.orgRole.isActive) {
    return {
      grants: emptyMap(),
      orgRoleId: user.orgRoleId,
      orgRoleCode: user.orgRole.code,
      orgRoleName: user.orgRole.name,
      audience: user.orgRole.audience,
      selfScoped: false,
      overridesApplied: 0,
    };
  }

  const { map, overridesApplied } = mergeRoleAndOverrides(
    user.orgRole.permissions,
    user.permissionOverrides,
  );

  return {
    grants: map,
    orgRoleId: user.orgRoleId,
    orgRoleCode: user.orgRole.code,
    orgRoleName: user.orgRole.name,
    audience: user.orgRole.audience,
    selfScoped: false,
    overridesApplied,
  };
}

export async function resolveTechnicianPermissions(
  technicianId: string,
): Promise<ResolvedPermissions> {
  const tech = await prisma.technician.findUnique({
    where: { id: technicianId },
    select: {
      orgRoleId: true,
      quotationCanCreate: true,
      quotationCanEdit: true,
      quotationCanExport: true,
      orgRole: {
        select: {
          id: true,
          code: true,
          name: true,
          audience: true,
          isActive: true,
          permissions: {
            select: {
              module: true,
              canView: true,
              canCreate: true,
              canEdit: true,
              canApprove: true,
              canDelete: true,
            },
          },
        },
      },
      permissionOverrides: {
        select: {
          module: true,
          denyModule: true,
          canView: true,
          canCreate: true,
          canEdit: true,
          canApprove: true,
        },
      },
    },
  });

  if (!tech) {
    return {
      grants: emptyMap(),
      orgRoleId: null,
      orgRoleCode: null,
      orgRoleName: null,
      audience: null,
      selfScoped: true,
      overridesApplied: 0,
    };
  }

  let rolePerms: RolePermRow[] = [];
  if (tech.orgRoleId && tech.orgRole && !tech.orgRole.isActive) {
    // Inactive assigned role → empty grants (align with admin users)
    return {
      grants: emptyMap(),
      orgRoleId: tech.orgRoleId,
      orgRoleCode: tech.orgRole.code,
      orgRoleName: tech.orgRole.name,
      audience: tech.orgRole.audience,
      selfScoped: true,
      overridesApplied: 0,
    };
  }
  if (tech.orgRole?.isActive) {
    rolePerms = tech.orgRole.permissions;
  } else {
    // No org role → full technician portal defaults (still clamped + self-scoped).
    // Inventory is opt-in via role only (TECH_DEFAULT_MODULES).
    for (const module of TECH_DEFAULT_MODULES) {
      const viewOnly =
        module === AppModule.PERFORMANCE || module === AppModule.ATTENDANCE;
      const leaveCreate = module === AppModule.LEAVE;
      rolePerms.push({
        module,
        canView: true,
        canCreate: viewOnly ? false : true,
        canEdit: viewOnly || leaveCreate ? false : true,
        canApprove: false,
        canDelete: false,
      });
    }
    // Legacy quotation flags can still widen quotes if somehow partial
    if (
      tech.quotationCanCreate ||
      tech.quotationCanEdit ||
      tech.quotationCanExport
    ) {
      const existing = rolePerms.find((p) => p.module === AppModule.QUOTATIONS);
      if (existing) {
        existing.canView = true;
        existing.canCreate =
          existing.canCreate || Boolean(tech.quotationCanCreate);
        existing.canEdit = existing.canEdit || Boolean(tech.quotationCanEdit);
      }
    }
  }

  const { map, overridesApplied } = mergeRoleAndOverrides(
    rolePerms,
    tech.permissionOverrides,
  );

  return {
    grants: clampForTechnician(map),
    orgRoleId: tech.orgRoleId,
    orgRoleCode: tech.orgRole?.code ?? null,
    orgRoleName: tech.orgRole?.name ?? null,
    audience: tech.orgRole?.audience ?? OrgRoleAudience.TECHNICIAN,
    selfScoped: true,
    overridesApplied,
  };
}

/** @deprecated prefer resolveUserPermissions */
export async function getUserModulePermissions(
  userId: string,
): Promise<ModulePermissionsMap> {
  return (await resolveUserPermissions(userId)).grants;
}

export async function loadPermissionsForActor(
  actor: JWTPayload,
): Promise<ModulePermissionsMap> {
  if (actor.role === "SUPER_ADMIN") {
    if (actor.isSystemAdmin) return fullPermissionsMap();
    return (await resolveUserPermissions(actor.id)).grants;
  }
  if (actor.role === "TECHNICIAN") {
    return (await resolveTechnicianPermissions(actor.id)).grants;
  }
    return emptyMap();
  }

export async function loadResolvedForActor(
  actor: JWTPayload,
): Promise<ResolvedPermissions> {
  if (actor.role === "SUPER_ADMIN") {
  if (actor.isSystemAdmin) {
      return {
        grants: fullPermissionsMap(),
        orgRoleId: null,
        orgRoleCode: "SYSTEM_ADMIN",
        orgRoleName: "System Admin",
        audience: OrgRoleAudience.ADMIN,
        selfScoped: false,
        overridesApplied: 0,
      };
    }
    return resolveUserPermissions(actor.id);
  }
  if (actor.role === "TECHNICIAN") {
    return resolveTechnicianPermissions(actor.id);
  }
  return {
    grants: emptyMap(),
    orgRoleId: null,
    orgRoleCode: null,
    orgRoleName: null,
    audience: null,
    selfScoped: false,
    overridesApplied: 0,
  };
}

export function permissionsToArray(
  perms: ModulePermissionsMap,
): Array<{ module: AppModule } & ModuleGrant> {
  return ALL_MODULES.map((module) => ({ module, ...perms[module] }));
}

export function chartPermissionsForRole(
  code: ChartRoleCode,
): Array<{ module: AppModule } & ModuleGrant> {
  const grants = CHART_ROLE_GRANTS[code] ?? {};
  return ALL_MODULES.map((module) => ({
    module,
    ...(grants[module] ?? EMPTY_GRANT),
  }));
}

/** Derive legacy quotation flags from module grants (for tech sync). */
export function quotationFlagsFromGrants(
  grants: ModulePermissionsMap | Partial<Record<AppModule, ModuleGrant>>,
): {
  quotationCanCreate: boolean;
  quotationCanEdit: boolean;
  quotationCanExport: boolean;
} {
  const q = grants[AppModule.QUOTATIONS];
  return {
    quotationCanCreate: Boolean(q?.canCreate),
    quotationCanEdit: Boolean(q?.canEdit),
    quotationCanExport: Boolean(q?.canView || q?.canEdit || q?.canCreate),
  };
}
