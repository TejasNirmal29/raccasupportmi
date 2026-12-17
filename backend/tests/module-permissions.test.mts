import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, before } from "node:test";
import { AppModule } from "@prisma/client.ts";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let CHART_ROLE_GRANTS: typeof import("../src/lib/module-permissions.mts").CHART_ROLE_GRANTS;
let TECH_ALLOWED_MODULES: typeof import("../src/lib/module-permissions.mts").TECH_ALLOWED_MODULES;
let TECH_APPROVAL_MODULES: typeof import("../src/lib/module-permissions.mts").TECH_APPROVAL_MODULES;
let TECH_DEFAULT_MODULES: typeof import("../src/lib/module-permissions.mts").TECH_DEFAULT_MODULES;
let MODULE_GROUPS: typeof import("../src/lib/module-permissions.mts").MODULE_GROUPS;
let MODULE_ACTIONS_BY_MODULE: typeof import("../src/lib/module-permissions.mts").MODULE_ACTIONS_BY_MODULE;
let evaluateCrossModuleGrantWarnings: typeof import("../src/lib/module-permissions.mts").evaluateCrossModuleGrantWarnings;
let CROSS_MODULE_GRANTS: typeof import("../src/lib/module-permissions.mts").CROSS_MODULE_GRANTS;
let normalizePermissionRow: typeof import("../src/lib/module-permissions.mts").normalizePermissionRow;
let stripDeleteGrants: typeof import("../src/lib/module-permissions.mts").stripDeleteGrants;
let clampForTechnician: typeof import("../src/lib/module-permissions.mts").clampForTechnician;
let fullPermissionsMap: typeof import("../src/lib/module-permissions.mts").fullPermissionsMap;
let hasQuotationPermission: typeof import("../src/modules/quotations/permissions.mts").hasQuotationPermission;

before(async () => {
  const mod = await import("../src/lib/module-permissions.mts");
  CHART_ROLE_GRANTS = mod.CHART_ROLE_GRANTS;
  TECH_ALLOWED_MODULES = mod.TECH_ALLOWED_MODULES;
  TECH_APPROVAL_MODULES = mod.TECH_APPROVAL_MODULES;
  TECH_DEFAULT_MODULES = mod.TECH_DEFAULT_MODULES;
  MODULE_GROUPS = mod.MODULE_GROUPS;
  MODULE_ACTIONS_BY_MODULE = mod.MODULE_ACTIONS_BY_MODULE;
  evaluateCrossModuleGrantWarnings = mod.evaluateCrossModuleGrantWarnings;
  CROSS_MODULE_GRANTS = mod.CROSS_MODULE_GRANTS;
  normalizePermissionRow = mod.normalizePermissionRow;
  stripDeleteGrants = mod.stripDeleteGrants;
  clampForTechnician = mod.clampForTechnician;
  fullPermissionsMap = mod.fullPermissionsMap;
  ({ hasQuotationPermission } = await import(
    "../src/modules/quotations/permissions.mts"
  ));
});

describe("CHART_ROLE_GRANTS matrix (org chart)", () => {
  it("never seeds canDelete on any chart grant", () => {
    for (const [role, grants] of Object.entries(CHART_ROLE_GRANTS)) {
      for (const [mod, g] of Object.entries(grants)) {
        assert.equal(
          g.canDelete,
          false,
          `${role}.${mod} must not grant delete`,
        );
      }
    }
  });

  it("Service Team defaults match chart", () => {
    assert.equal(CHART_ROLE_GRANTS.SERVICE[AppModule.TICKETS]?.canCreate, true);
    assert.equal(CHART_ROLE_GRANTS.SERVICE[AppModule.WARRANTY]?.canEdit, true);
    assert.equal(CHART_ROLE_GRANTS.SERVICE[AppModule.INVENTORY]?.canView, true);
    assert.equal(CHART_ROLE_GRANTS.SERVICE[AppModule.EXPENSES]?.canEdit, true);
    assert.equal(CHART_ROLE_GRANTS.SERVICE[AppModule.REMINDERS]?.canView, true);
    assert.equal(
      CHART_ROLE_GRANTS.SERVICE[AppModule.QUOTATIONS]?.canView,
      undefined,
    );
  });

  it("Sales vs Procurement split matches chart", () => {
    assert.equal(CHART_ROLE_GRANTS.SALES[AppModule.QUOTATIONS]?.canCreate, true);
    assert.equal(
      CHART_ROLE_GRANTS.SALES[AppModule.CUSTOMER_POS]?.canCreate,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.SALES[AppModule.PURCHASE_ORDERS]?.canView,
      undefined,
    );
    assert.equal(
      CHART_ROLE_GRANTS.SALES[AppModule.CUSTOMERS]?.canView,
      undefined,
    );
    assert.equal(
      CHART_ROLE_GRANTS.PROCUREMENT[AppModule.PURCHASE_ENQUIRY]?.canCreate,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.PROCUREMENT[AppModule.PURCHASE_ORDERS]?.canApprove,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.PROCUREMENT[AppModule.VENDORS]?.canView,
      undefined,
    );
    assert.equal(
      CHART_ROLE_GRANTS.PROCUREMENT[AppModule.QUOTATIONS]?.canView,
      undefined,
    );
  });

  it("Logistics and HR defaults match chart", () => {
    assert.equal(CHART_ROLE_GRANTS.LOGISTICS[AppModule.INVENTORY]?.canEdit, true);
    assert.equal(CHART_ROLE_GRANTS.LOGISTICS[AppModule.EXPENSES]?.canEdit, true);
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.ATTENDANCE]?.canEdit,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.LEAVE]?.canApprove,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.LEAVE]?.canEdit,
      false,
    );
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.INVENTORY]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.PURCHASE_ORDERS]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.DELIVERY_CHALLANS]?.canView,
      undefined,
    );
  });

  it("General Set-Up + Audit restrictions match chart", () => {
    assert.equal(
      CHART_ROLE_GRANTS.SITE_SUPERVISOR[AppModule.CUSTOMERS]?.canEdit,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.SITE_SUPERVISOR[AppModule.BRANCHES]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.SITE_SUPERVISOR[AppModule.BRANCHES]?.canCreate,
      false,
    );
    assert.equal(
      CHART_ROLE_GRANTS.BRANCH_HEAD[AppModule.EXPENSES]?.canApprove,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.BRANCH_HEAD[AppModule.EXPENSES]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.SITE_SUPERVISOR[AppModule.AUDIT]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.DEPT_HEAD[AppModule.AUDIT]?.canView,
      undefined,
    );
    assert.equal(
      CHART_ROLE_GRANTS.DEPT_HEAD[AppModule.PERFORMANCE]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.SERVICE[AppModule.BRANCHES]?.canView,
      undefined,
    );
  });

  it("TECH roles only use TECH_ALLOWED_MODULES", () => {
    const techCodes = Object.keys(CHART_ROLE_GRANTS).filter((c) =>
      c.startsWith("TECH_"),
    );
    for (const code of techCodes) {
      for (const mod of Object.keys(
        CHART_ROLE_GRANTS[code as keyof typeof CHART_ROLE_GRANTS],
      )) {
        assert.ok(
          TECH_ALLOWED_MODULES.has(mod as AppModule),
          `${code} grants ${mod} outside TECH_ALLOWED_MODULES`,
        );
      }
    }
  });

  it("SALES admin and TECH_SALES include Leads", () => {
    assert.equal(CHART_ROLE_GRANTS.SALES[AppModule.LEADS]?.canEdit, true);
    assert.equal(CHART_ROLE_GRANTS.TECH_SALES[AppModule.LEADS]?.canEdit, true);
    assert.equal(
      CHART_ROLE_GRANTS.SITE_SUPERVISOR[AppModule.LEADS]?.canEdit,
      true,
    );
    assert.equal(CHART_ROLE_GRANTS.TECH_FIELD[AppModule.LEADS]?.canView, true);
    assert.ok(TECH_ALLOWED_MODULES.has(AppModule.LEADS));
  });

  it("TECH opt-in modules are excluded from default technician grants", () => {
    assert.ok(!TECH_DEFAULT_MODULES.has(AppModule.INVENTORY));
    assert.ok(!TECH_DEFAULT_MODULES.has(AppModule.VENDORS));
    assert.ok(!TECH_DEFAULT_MODULES.has(AppModule.PURCHASE_ENQUIRY));
    assert.ok(!TECH_DEFAULT_MODULES.has(AppModule.PURCHASE_ORDERS));
    assert.ok(!TECH_DEFAULT_MODULES.has(AppModule.CUSTOMER_POS));
    assert.ok(TECH_DEFAULT_MODULES.has(AppModule.CUSTOMERS));
    assert.ok(TECH_DEFAULT_MODULES.has(AppModule.LEADS));
  });

  it("TECH_LOGISTICS / TECH_SERVICE can hold inventory", () => {
    assert.equal(
      CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.INVENTORY]?.canCreate,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.INVENTORY]?.canEdit,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_SERVICE[AppModule.INVENTORY]?.canView,
      true,
    );
    assert.ok(TECH_ALLOWED_MODULES.has(AppModule.INVENTORY));
  });

  it("TECH_LOGISTICS / TECH_SALES can hold delivery challans", () => {
    assert.equal(
      CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.DELIVERY_CHALLANS]?.canEdit,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_SALES[AppModule.DELIVERY_CHALLANS]?.canCreate,
      true,
    );
    assert.ok(TECH_ALLOWED_MODULES.has(AppModule.DELIVERY_CHALLANS));
  });

  it("DC-only logistics techs do not need quotation access for DC flows", () => {
    assert.equal(
      CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.QUOTATIONS],
      undefined,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.DELIVERY_CHALLANS]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.DELIVERY_CHALLANS]?.canEdit,
      true,
    );
  });

  it("TECH_LOGISTICS grants Customer POs view/create/edit only", () => {
    assert.deepEqual(CHART_ROLE_GRANTS.TECH_LOGISTICS[AppModule.CUSTOMER_POS], {
      canView: true,
      canCreate: true,
      canEdit: true,
      canApprove: false,
      canDelete: false,
    });
    assert.ok(TECH_ALLOWED_MODULES.has(AppModule.CUSTOMER_POS));
  });

  it("SUPER_ADMIN preset grants Customer POs all actions except delete", () => {
    assert.deepEqual(CHART_ROLE_GRANTS.SUPER_ADMIN[AppModule.CUSTOMER_POS], {
      canView: true,
      canCreate: true,
      canEdit: true,
      canApprove: true,
      canDelete: false,
    });
  });

  it("Customer PO migration SQL is scoped to TECH_LOGISTICS and SUPER_ADMIN system roles", () => {
    const sql = readFileSync(
      resolve(
        process.cwd(),
        "prisma/migrations/20261217120000_tech_logistics_customer_pos/migration.sql",
      ),
      "utf8",
    );
    assert.match(
      sql,
      /\('TECH_LOGISTICS',\s*'TECHNICIAN'::"OrgRoleAudience",\s*true,\s*true,\s*true,\s*false,\s*false\)/,
    );
    assert.match(
      sql,
      /\('SUPER_ADMIN',\s*'ADMIN'::"OrgRoleAudience",\s*true,\s*true,\s*true,\s*true,\s*false\)/,
    );
    assert.match(sql, /r\.code\s*=\s*v\.code/);
    assert.match(sql, /r\."isSystem"\s*=\s*true/);
    assert.match(sql, /r\.audience\s*=\s*v\.audience/);
    assert.match(sql, /'CUSTOMER_POS'::"AppModule"/);
    assert.match(sql, /ON CONFLICT \("roleId", module\) DO UPDATE/);
    assert.doesNotMatch(
      sql,
      /TECH_SERVICE|TECH_SALES|TECH_PROCUREMENT|TECH_HR_FINANCE|TECH_FIELD|TECH_QUOTES/,
    );
  });

  it("TECH_SERVICE / TECH_SALES mirror department defaults", () => {
    assert.equal(
      CHART_ROLE_GRANTS.TECH_SERVICE[AppModule.WARRANTY]?.canEdit,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_SALES[AppModule.QUOTATIONS]?.canCreate,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.TECH_FIELD[AppModule.QUOTATIONS]?.canView,
      undefined,
    );
  });

  it("TECH_QUOTES matches TECH_SALES matrix", () => {
    assert.deepEqual(
      CHART_ROLE_GRANTS.TECH_QUOTES,
      CHART_ROLE_GRANTS.TECH_SALES,
    );
  });
});

describe("MODULE_GROUPS + MODULE_ACTIONS_BY_MODULE", () => {
  it("does not list the same module twice within one audience", () => {
    for (const audience of ["ADMIN", "TECHNICIAN"] as const) {
      const seen = new Set<string>();
      for (const group of MODULE_GROUPS) {
        const audiences = group.audiences ?? [];
        if (audiences.length && !audiences.includes(audience as never)) {
          continue;
        }
        for (const mod of group.modules) {
          assert.equal(
            seen.has(mod),
            false,
            `${mod} appears twice for ${audience} (also in another group)`,
          );
          seen.add(mod);
        }
      }
    }
  });

  it("approve only on workflow modules", () => {
    const withApprove = Object.entries(MODULE_ACTIONS_BY_MODULE)
      .filter(([, actions]) => actions.includes("approve"))
      .map(([m]) => m)
      .sort();
    assert.deepEqual(
      withApprove,
      [
        AppModule.DELIVERY_CHALLANS,
        AppModule.EXPENSES,
        AppModule.LEAVE,
        AppModule.PURCHASE_ORDERS,
        AppModule.QUOTATIONS,
      ].sort(),
    );
  });

  it("normalizePermissionRow clamps unused actions", () => {
    const row = normalizePermissionRow({
      module: AppModule.TICKETS,
      canView: true,
      canCreate: true,
      canEdit: true,
      canApprove: true,
      canDelete: true,
    });
    assert.equal(row.canApprove, false);
    assert.equal(row.canDelete, false);
    assert.equal(row.canCreate, true);
  });

  it("reminders and branches are view-only", () => {
    assert.deepEqual(MODULE_ACTIONS_BY_MODULE[AppModule.REMINDERS], ["view"]);
    assert.deepEqual(MODULE_ACTIONS_BY_MODULE[AppModule.BRANCHES], ["view"]);
  });

  it("cross-module rules flag missing paired grants", () => {
    const warnings = evaluateCrossModuleGrantWarnings({
      [AppModule.DELIVERY_CHALLANS]: {
        canView: true,
        canCreate: true,
        canEdit: false,
        canApprove: false,
        canDelete: false,
      },
      [AppModule.INVENTORY]: {
        canView: true,
        canCreate: false,
        canEdit: false,
        canApprove: false,
        canDelete: false,
      },
    });
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].id, "dc-inventory-serials");
    assert.ok(
      warnings[0].missing.some((m) => m.module === AppModule.INVENTORY),
    );
  });

  it("cross-module rules skip navOnly entries", () => {
    assert.ok(CROSS_MODULE_GRANTS.some((r) => r.id === "po-hub-nav" && r.navOnly));
    const warnings = evaluateCrossModuleGrantWarnings({
      [AppModule.PURCHASE_ORDERS]: {
        canView: true,
        canCreate: false,
        canEdit: false,
        canApprove: false,
        canDelete: false,
      },
    });
    assert.equal(
      warnings.filter((w) => w.id === "po-hub-nav").length,
      0,
    );
  });
});

describe("permission helpers", () => {
  it("stripDeleteGrants clears delete", () => {
    const g = stripDeleteGrants({
      canView: true,
      canCreate: true,
      canEdit: true,
      canApprove: true,
      canDelete: true,
    });
    assert.equal(g.canDelete, false);
    assert.equal(g.canView, true);
  });

  it("technician approval policy is explicit and limited to delivery challans", () => {
    assert.deepEqual([...TECH_APPROVAL_MODULES], [
      AppModule.DELIVERY_CHALLANS,
    ]);
  });

  it("clampForTechnician keeps only technician-approved workflow authority", () => {
    const clamped = clampForTechnician(fullPermissionsMap());

    assert.equal(clamped[AppModule.QUOTATIONS].canApprove, false);
    assert.equal(clamped[AppModule.PURCHASE_ORDERS].canApprove, false);
    assert.equal(clamped[AppModule.DELIVERY_CHALLANS].canApprove, true);
  });

  it("never permits a technician to approve a quotation", () => {
    const technicianWithHistoricalApproval = {
      isSystemAdmin: false,
      isTechnician: true,
      quotationCanCreate: true,
      quotationCanEdit: true,
      quotationCanApprove: true,
      quotationCanExport: true,
      quotationCanDelete: false,
      quotationViewOnly: false,
      fromModuleGrants: true,
    };

    assert.equal(
      hasQuotationPermission(technicianWithHistoricalApproval, "approve"),
      false,
    );
    assert.equal(
      hasQuotationPermission(technicianWithHistoricalApproval, "edit"),
      true,
    );
  });

  it("treats missing quotation grants as denied, not as a valid permission", () => {
    assert.equal(hasQuotationPermission(null, "view"), false);
  });

  it("fullPermissionsMap grants all modules including delete", () => {
    const map = fullPermissionsMap();
    assert.equal(map[AppModule.TICKETS].canDelete, true);
    assert.equal(map[AppModule.ROLES].canView, true);
  });
});
