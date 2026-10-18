// src/lib/module-permissions.mts
//
// Unified RBAC: OrgRole (group) + ActorPermissionOverride (per person).
// Technicians only receive TECH_ALLOWED_MODULES. Iravya Procurement is an explicit opt-in to the shared RIPL queue.

import { AppModule, OrgRoleAudience } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

export type ModuleAction = "view" | "create" | "edit" | "approve" | "delete";

export const ALL_MODULES = Object.values(AppModule) as AppModule[];

/** Modules technicians may ever hold (portal + clamp). Inventory/procurement opt-in via role. */
export const TECH_ALLOWED_MODULES: ReadonlySet<AppModule> = new Set([
  AppModule.TICKETS,
  AppModule.WARRANTY,
  AppModule.QUOTATIONS,
  AppModule.PURCHASE_ENQUIRY,
  AppModule.PURCHASE_ORDERS,
  AppModule.IRAVYA_PROCUREMENT,
  AppModule.CUSTOMER_POS,
  AppModule.EXPENSES,
  AppModule.REMINDERS,
  AppModule.PERFORMANCE,
  AppModule.LEAVE,
  AppModule.ATTENDANCE,
  AppModule.CUSTOMERS,
  AppModule.LEADS,
  AppModule.VENDORS,
  AppModule.INVENTORY,
  AppModule.DELIVERY_CHALLANS,
]);

/** Field modules granted only when the org role explicitly includes them. */
export const TECH_OPT_IN_MODULES: ReadonlySet<AppModule> = new Set([
  AppModule.INVENTORY,
  AppModule.IRAVYA_PROCUREMENT,
  AppModule.VENDORS,
  AppModule.PURCHASE_ENQUIRY,
  AppModule.PURCHASE_ORDERS,
  AppModule.CUSTOMER_POS,
]);

/**
 * Modules granted when a technician has no org role.
 * Inventory and procurement modules are opt-in via field roles.
 */
export const TECH_DEFAULT_MODULES: ReadonlySet<AppModule> = new Set(
  [...TECH_ALLOWED_MODULES].filter((m) => !TECH_OPT_IN_MODULES.has(m)),
);

/** Workflow approvals technicians may perform when explicitly granted by role/override. */
export const TECH_APPROVAL_MODULES: ReadonlySet<AppModule> = new Set([
  AppModule.DELIVERY_CHALLANS,
]);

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
  /** Technician data is normally self-scoped; Iravya Procurement is an explicitly granted shared RIPL queue. */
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
  const raw: ModuleGrant = {
    canView: canView || canCreate || canEdit || canApprove,
    canCreate,
    canEdit,
    canApprove,
    canDelete: false,
  };
  return {
    module: row.module,
    ...clampGrantToAllowedActions(row.module, raw),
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

export function clampForTechnician(map: ModulePermissionsMap): ModulePermissionsMap {
  const out = emptyMap();
  for (const m of TECH_ALLOWED_MODULES) {
    const grant = stripDeleteGrants(map[m] ?? EMPTY_GRANT);
    out[m] = {
      ...grant,
      canApprove: TECH_APPROVAL_MODULES.has(m) ? grant.canApprove : false,
    };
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

/**
 * Actions the API actually enforces per module.
 * Roles UI only shows these; save/seed clamps anything else off.
 * Delete is never org-grantable (System Admin only).
 */
export const MODULE_ACTIONS_BY_MODULE: Record<AppModule, ModuleAction[]> = {
  [AppModule.TICKETS]: ["view", "create", "edit"],
  [AppModule.WARRANTY]: ["view", "create", "edit"],
  [AppModule.QUOTATIONS]: ["view", "create", "edit", "approve"],
  [AppModule.PURCHASE_ENQUIRY]: ["view", "create", "edit"],
  [AppModule.PURCHASE_ORDERS]: ["view", "create", "edit", "approve"],
  [AppModule.IRAVYA_PROCUREMENT]: ["view", "edit"],
  [AppModule.CUSTOMER_POS]: ["view", "create", "edit"],
  [AppModule.DELIVERY_CHALLANS]: ["view", "create", "edit", "approve"],
  [AppModule.INVENTORY]: ["view", "create", "edit"],
  [AppModule.EXPENSES]: ["view", "create", "edit", "approve"],
  [AppModule.ATTENDANCE]: ["view", "edit"],
  [AppModule.LEAVE]: ["view", "create", "approve"],
  [AppModule.BRANCHES]: ["view"],
  [AppModule.VENDORS]: ["view", "create", "edit"],
  [AppModule.CUSTOMERS]: ["view", "create", "edit"],
  [AppModule.LEADS]: ["view", "create", "edit"],
  [AppModule.TECHNICIANS]: ["view", "create", "edit"],
  [AppModule.DEPARTMENTS]: ["view", "create", "edit"],
  [AppModule.ROLES]: ["view", "create", "edit"],
  [AppModule.PERFORMANCE]: ["view"],
  [AppModule.AUDIT]: ["view"],
  [AppModule.SETTINGS]: ["view", "create", "edit"],
  [AppModule.REMINDERS]: ["view"],
};

/** API / UI flows that need grants on more than one module (all required unless requiresAny). */
export type CrossModuleGrantRule = {
  id: string;
  feature: string;
  when: { module: AppModule; action: ModuleAction };
  requires?: { module: AppModule; action: ModuleAction }[];
  /** Satisfy at least one when set (e.g. nav hub tabs). */
  requiresAny?: { module: AppModule; action: ModuleAction }[];
  hint: string;
  /** true = route gate only; not evaluated for role save warnings */
  navOnly?: boolean;
};

export const CROSS_MODULE_GRANTS: CrossModuleGrantRule[] = [
  {
    id: "dc-inventory-serials",
    feature: "Add inventory serials on a Delivery Challan",
    when: { module: AppModule.DELIVERY_CHALLANS, action: "create" },
    requires: [{ module: AppModule.INVENTORY, action: "create" }],
    hint: "API: POST /delivery-challans/inventory-serials requires DC Create + Inventory Create.",
  },
  {
    id: "quote-add-customer",
    feature: "Add a new customer from the quote form",
    when: { module: AppModule.QUOTATIONS, action: "create" },
    requires: [{ module: AppModule.CUSTOMERS, action: "create" }],
    hint: "UI: quote form “Add customer” needs Customers → Create.",
  },
  {
    id: "po-inline-vendor",
    feature: "Create or upload vendors from the PO flow",
    when: { module: AppModule.PURCHASE_ORDERS, action: "create" },
    requires: [{ module: AppModule.VENDORS, action: "create" }],
    hint: "API: vendor create/upload under /purchase-orders/vendors needs Vendors → Create.",
  },
  {
    id: "po-hub-nav",
    feature: "Purchase Orders hub (Customer PO + Vendor PO tabs)",
    when: { module: AppModule.PURCHASE_ORDERS, action: "view" },
    requiresAny: [
      { module: AppModule.PURCHASE_ORDERS, action: "view" },
      { module: AppModule.CUSTOMER_POS, action: "view" },
    ],
    hint: "Nav: hub opens if either Purchase Orders View or Customer POs View.",
    navOnly: true,
  },
];

export type CrossModuleGrantWarning = {
  id: string;
  feature: string;
  hint: string;
  missing: { module: AppModule; action: ModuleAction; label: string }[];
};

function grantHasAction(
  g: ModuleGrant | undefined,
  action: ModuleAction,
): boolean {
  if (!g) return false;
  switch (action) {
    case "view":
      return Boolean(g.canView);
    case "create":
      return Boolean(g.canCreate);
    case "edit":
      return Boolean(g.canEdit);
    case "approve":
      return Boolean(g.canApprove);
    case "delete":
      return Boolean(g.canDelete);
  }
}

/** Warn when a role enables `when` but not all `requires` grants (skips navOnly rules). */
export function evaluateCrossModuleGrantWarnings(
  grants: Partial<Record<AppModule, ModuleGrant>>,
): CrossModuleGrantWarning[] {
  const warnings: CrossModuleGrantWarning[] = [];
  for (const rule of CROSS_MODULE_GRANTS) {
    if (rule.navOnly) continue;
    const whenGrant = grants[rule.when.module];
    if (!grantHasAction(whenGrant, rule.when.action)) continue;

    const missing: CrossModuleGrantWarning["missing"] = [];
    for (const req of rule.requires ?? []) {
      if (!grantHasAction(grants[req.module], req.action)) {
        missing.push({
          module: req.module,
          action: req.action,
          label: `${MODULE_LABELS[req.module]} → ${req.action}`,
        });
      }
    }
    if (missing.length) {
      warnings.push({
        id: rule.id,
        feature: rule.feature,
        hint: rule.hint,
        missing,
      });
    }
  }
  return warnings;
}

/** Short dependency notes shown under each module row in Roles UI. */
export const MODULE_DEPENDENCY_HINTS: Partial<Record<AppModule, string>> = {
  [AppModule.WARRANTY]:
    "Warranty pages use Warranty grants. Serial lookup during ticket creation requires Tickets → Create (API gate).",
  [AppModule.QUOTATIONS]:
    "Add-customer on a quote needs Customers → Create. Optional: PE from quote needs Purchase Enquiry → Create.",
  [AppModule.DELIVERY_CHALLANS]:
    "Approve = dispatch. Stock serials on a DC also need Inventory → Create.",
  [AppModule.PURCHASE_ORDERS]:
    "Approve = confirm/send. Inline vendor create needs Vendors → Create.",
  [AppModule.INVENTORY]:
    "Create is required to add serials while building a Delivery Challan.",
  [AppModule.BRANCHES]:
    "View only here — creating/editing branches is System Admin only.",
  [AppModule.REMINDERS]: "View only — reminder APIs do not use Create/Edit.",
  [AppModule.CUSTOMER_POS]:
    "Purchase Orders hub tab opens with Customer POs View or Purchase Orders View.",
  [AppModule.LEADS]:
    "CRM inbound leads and campaigns. Public capture links; admins assign; technicians see assigned or self-created leads.",
};

export function allowedActionsForModule(module: AppModule): ModuleAction[] {
  return MODULE_ACTIONS_BY_MODULE[module] ?? ["view"];
}

export function clampGrantToAllowedActions(
  module: AppModule,
  g: ModuleGrant,
): ModuleGrant {
  const allowed = new Set(allowedActionsForModule(module));
  return {
    canView: allowed.has("view") ? g.canView : false,
    canCreate: allowed.has("create") ? g.canCreate : false,
    canEdit: allowed.has("edit") ? g.canEdit : false,
    canApprove: allowed.has("approve") ? g.canApprove : false,
    canDelete: false,
  };
}

export const MODULE_GROUPS: {
  key: string;
  label: string;
  modules: AppModule[];
  hint?: string;
  audiences?: OrgRoleAudience[];
}[] = [
  {
    key: "service",
    label: "Service",
    modules: [AppModule.TICKETS, AppModule.WARRANTY],
    hint: "Tickets and warranty.",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "sales",
    label: "Sales",
    modules: [
      AppModule.QUOTATIONS,
      AppModule.CUSTOMER_POS,
      AppModule.DELIVERY_CHALLANS,
    ],
    hint: "Quotes, customer POs (office), delivery challans. DC stock serials also need Logistics → Inventory Create.",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "procurement",
    label: "Procurement",
    modules: [AppModule.PURCHASE_ENQUIRY, AppModule.PURCHASE_ORDERS, AppModule.IRAVYA_PROCUREMENT],
    hint: "Vendor enquiry, vendor POs, and the shared Iravya Procurement queue. Grant only to staff who handle RIPL requests.",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "logistics",
    label: "Logistics",
    modules: [AppModule.INVENTORY, AppModule.EXPENSES],
    hint: "Products/inventory and expenses. Inventory Create is required for DC stock serials.",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "hr",
    label: "HR & Leave",
    modules: [AppModule.ATTENDANCE, AppModule.LEAVE],
    hint: "Attendance edit = settings/corrections. Leave approve = office only.",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "profile",
    label: "Reminders",
    modules: [AppModule.REMINDERS],
    hint: "View access for reminder lists. Profile itself is always available.",
    audiences: [OrgRoleAudience.ADMIN, OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "field",
    label: "Field extras",
    modules: [AppModule.CUSTOMERS, AppModule.LEADS, AppModule.VENDORS, AppModule.PERFORMANCE],
    hint: "Field portal only. Customers/leads/vendors respect module grants on home and API.",
    audiences: [OrgRoleAudience.TECHNICIAN],
  },
  {
    key: "setup",
    label: "General Set-Up",
    modules: [
      AppModule.BRANCHES,
      AppModule.CUSTOMERS,
      AppModule.LEADS,
      AppModule.VENDORS,
      AppModule.TECHNICIANS,
      AppModule.DEPARTMENTS,
      AppModule.ROLES,
      AppModule.SETTINGS,
    ],
    hint: "Office setup. Branch create/edit stays System Admin.",
    audiences: [OrgRoleAudience.ADMIN],
  },
  {
    key: "overview",
    label: "Company Overview",
    modules: [AppModule.PERFORMANCE],
    hint: "Branch and company KPIs.",
    audiences: [OrgRoleAudience.ADMIN],
  },
  {
    key: "audit",
    label: "Audit",
    modules: [AppModule.AUDIT],
    hint: "Super Admin, Site Supervisor, Branch Head (not Dept Head).",
    audiences: [OrgRoleAudience.ADMIN],
  },
];

const SETUP_VIEW = grant(["view"]);
const SETUP_MANAGE = grant(["view", "create", "edit"]);

/** General Set-Up + overview shared by Site Supervisor / Branch Head / Dept Head */
const MANAGEMENT_SETUP: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.BRANCHES]: SETUP_VIEW,
  [AppModule.CUSTOMERS]: SETUP_MANAGE,
  [AppModule.LEADS]: SETUP_MANAGE,
  [AppModule.VENDORS]: SETUP_MANAGE,
  [AppModule.TECHNICIANS]: SETUP_MANAGE,
  [AppModule.DEPARTMENTS]: SETUP_MANAGE,
  [AppModule.ROLES]: SETUP_VIEW,
  [AppModule.SETTINGS]: SETUP_MANAGE,
  [AppModule.PERFORMANCE]: grant(["view"]),
  [AppModule.EXPENSES]: grant(["view", "approve"]),
  [AppModule.REMINDERS]: grant(["view"]),
};

/** Audit — Super Admin + Site Supervisor + Branch Head only (chart). */
const WITH_AUDIT: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.AUDIT]: grant(["view"]),
};

/** Reminders for every chart role (API is view-only). */
const WITH_REMINDERS: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.REMINDERS]: grant(["view"]),
};

/** Shared field baseline for technician roles (always self-scoped at resolve). */
const TECH_CORE: Partial<Record<AppModule, ModuleGrant>> = {
  ...WITH_REMINDERS,
  [AppModule.LEAVE]: grant(["view", "create"]),
  [AppModule.ATTENDANCE]: grant(["view"]),
  [AppModule.LEADS]: grant(["view", "create", "edit"]),
};

/** Field leadership — broad tech portal, still self-scoped. */
const TECH_LEADERSHIP: Partial<Record<AppModule, ModuleGrant>> = {
  [AppModule.TICKETS]: grant(["view", "create", "edit"]),
  [AppModule.WARRANTY]: grant(["view", "create", "edit"]),
  [AppModule.QUOTATIONS]: grant(["view", "create", "edit"]),
  [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
  [AppModule.CUSTOMERS]: grant(["view", "create", "edit"]),
  [AppModule.LEADS]: grant(["view", "create", "edit"]),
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
    [AppModule.LEADS]: grant(["view", "create", "edit"]),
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
  /** HR / Accounts / Finance: Attendance, Leave, Expense approve, Inventory/PO view */
  HR_FINANCE: {
    [AppModule.ATTENDANCE]: grant(["view", "edit"]),
    [AppModule.LEAVE]: grant(["view", "create", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "approve"]),
    [AppModule.INVENTORY]: grant(["view"]),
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
    [AppModule.LEADS]: grant(["view", "create", "edit"]),
    ...TECH_CORE,
  },
  /** Legacy alias — same matrix as TECH_SALES */
  TECH_QUOTES: {
    [AppModule.QUOTATIONS]: grant(["view", "create", "edit"]),
    [AppModule.DELIVERY_CHALLANS]: grant(["view", "create", "edit", "approve"]),
    [AppModule.EXPENSES]: grant(["view", "create", "edit"]),
    [AppModule.CUSTOMERS]: grant(["view"]),
    [AppModule.LEADS]: grant(["view", "create", "edit"]),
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
      "Admin · Quotes + Customer PO + Delivery Challans, Leads, Expenses, Reminders",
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
      "Admin · Attendance, Leave, Expense approve, Inventory/PO view, Reminders",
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
    description: "Tech · Tickets, Expenses, Leave, Leads, Reminders — self-scoped",
  },
  {
    code: "TECH_SERVICE",
    name: "Service (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description:
      "Tech · Tickets, Warranty, Inventory view, Expenses, Leads, Reminders — self-scoped",
  },
  {
    code: "TECH_SALES",
    name: "Sales (Field)",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description:
      "Tech · Quotes + Delivery Challans, Customers, Leads, Expenses, Reminders — self-scoped",
  },
  {
    code: "TECH_QUOTES",
    name: "Technician + Quotes",
    isSystem: true,
    audience: OrgRoleAudience.TECHNICIAN,
    description:
      "Tech · Legacy alias of Sales (Field) — prefer TECH_SALES — self-scoped",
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
  [AppModule.IRAVYA_PROCUREMENT]: "Iravya Procurement",
  [AppModule.CUSTOMER_POS]: "Customer POs",
  [AppModule.DELIVERY_CHALLANS]: "Delivery Challans",
  [AppModule.INVENTORY]: "Inventory",
  [AppModule.EXPENSES]: "Expenses",
  [AppModule.ATTENDANCE]: "Attendance",
  [AppModule.LEAVE]: "Leave",
  [AppModule.BRANCHES]: "Branches",
  [AppModule.VENDORS]: "Vendors",
  [AppModule.CUSTOMERS]: "Customers",
  [AppModule.LEADS]: "Leads",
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

  // Non-system admins must have an active organization role. This keeps the
  // permission engine aligned with middleware enforcement across every module.
  if (!user.orgRoleId || !user.orgRole) {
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
  return ALL_MODULES.map((module) =>
    normalizePermissionRow({
      module,
      ...(grants[module] ?? EMPTY_GRANT),
    }),
  );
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
