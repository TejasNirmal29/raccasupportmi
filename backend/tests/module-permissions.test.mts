import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { AppModule } from "@prisma/client.ts";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let CHART_ROLE_GRANTS: typeof import("../src/lib/module-permissions.mts").CHART_ROLE_GRANTS;
let TECH_ALLOWED_MODULES: typeof import("../src/lib/module-permissions.mts").TECH_ALLOWED_MODULES;
let stripDeleteGrants: typeof import("../src/lib/module-permissions.mts").stripDeleteGrants;
let fullPermissionsMap: typeof import("../src/lib/module-permissions.mts").fullPermissionsMap;

before(async () => {
  const mod = await import("../src/lib/module-permissions.mts");
  CHART_ROLE_GRANTS = mod.CHART_ROLE_GRANTS;
  TECH_ALLOWED_MODULES = mod.TECH_ALLOWED_MODULES;
  stripDeleteGrants = mod.stripDeleteGrants;
  fullPermissionsMap = mod.fullPermissionsMap;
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
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.INVENTORY]?.canView,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.HR_FINANCE[AppModule.PURCHASE_ORDERS]?.canView,
      true,
    );
  });

  it("General Set-Up + Audit restrictions match chart", () => {
    assert.equal(
      CHART_ROLE_GRANTS.SITE_SUPERVISOR[AppModule.CUSTOMERS]?.canEdit,
      true,
    );
    assert.equal(
      CHART_ROLE_GRANTS.BRANCH_HEAD[AppModule.AUDIT]?.canView,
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

  it("TECH_LOGISTICS / TECH_SERVICE can hold inventory", () => {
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

  it("fullPermissionsMap grants all modules including delete", () => {
    const map = fullPermissionsMap();
    assert.equal(map[AppModule.TICKETS].canDelete, true);
    assert.equal(map[AppModule.ROLES].canView, true);
  });
});
