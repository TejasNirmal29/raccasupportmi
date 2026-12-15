import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { AppModule } from "@prisma/client.ts";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";
process.env.JWT_SECRET ??= "test-jwt-secret-for-unit-tests";

let hasModulePermission: typeof import("../src/lib/module-permissions.mts")["hasModulePermission"];
let customerRouter: typeof import("../src/modules/customer/router.mts")["default"];
let CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS: typeof import("../src/modules/customer/router.mts")["CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS"];
let CUSTOMER_DIRECTORY_READ_QUALIFYING_PERMISSIONS: typeof import("../src/modules/customer/router.mts")["CUSTOMER_DIRECTORY_READ_QUALIFYING_PERMISSIONS"];
let CUSTOMER_DETAIL_READ_QUALIFYING_PERMISSIONS: typeof import("../src/modules/customer/router.mts")["CUSTOMER_DETAIL_READ_QUALIFYING_PERMISSIONS"];

const qualifiesForCustomerSearch = (
  permissions: Record<string, Record<string, boolean>>,
): boolean =>
  CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS.some(([module, action]) =>
    hasModulePermission(permissions, module, action),
  );

const qualifiesForCustomerDirectoryRead = (
  permissions: Record<string, Record<string, boolean>>,
): boolean =>
  CUSTOMER_DIRECTORY_READ_QUALIFYING_PERMISSIONS.some(([module, action]) =>
    hasModulePermission(permissions, module, action),
  );

const qualifiesForCustomerDetailRead = (
  permissions: Record<string, Record<string, boolean>>,
): boolean =>
  CUSTOMER_DETAIL_READ_QUALIFYING_PERMISSIONS.some(([module, action]) =>
    hasModulePermission(permissions, module, action),
  );

before(async () => {
  ({ hasModulePermission } = await import(
    "../src/lib/module-permissions.mts"
  ));
  ({
    default: customerRouter,
    CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS,
    CUSTOMER_DIRECTORY_READ_QUALIFYING_PERMISSIONS,
    CUSTOMER_DETAIL_READ_QUALIFYING_PERMISSIONS,
  } = await import("../src/modules/customer/router.mts"));
});

describe("Customer search permissions", () => {
  it("registers /search and /search-lite routes on customer router", () => {
    const routePaths = customerRouter.stack
      .filter((layer) => layer.route)
      .map((layer) => layer.route?.path);

    assert.ok(routePaths.includes("/search"));
    assert.ok(routePaths.includes("/search-lite"));
  });

  it("qualifies an actor with CUSTOMER_POS create or edit permission", () => {
    assert.equal(
      qualifiesForCustomerSearch({
        [AppModule.CUSTOMER_POS]: { canCreate: true },
      }),
      true,
    );
    assert.equal(
      qualifiesForCustomerSearch({
        [AppModule.CUSTOMER_POS]: { canEdit: true },
      }),
      true,
    );
  });

  it("rejects an actor with no qualifying permissions", () => {
    assert.equal(qualifiesForCustomerSearch({}), false);
    assert.equal(
      qualifiesForCustomerSearch({
        [AppModule.CUSTOMER_POS]: { canView: true },
      }),
      false,
    );
  });

  it("registers / and /:id routes on customer router", () => {
    const routePaths = customerRouter.stack
      .filter((layer) => layer.route)
      .map((layer) => layer.route?.path);

    assert.ok(routePaths.includes("/"));
    assert.ok(routePaths.includes("/:id"));
  });

  it("qualifies CUSTOMERS view or CUSTOMER_POS view for directory read", () => {
    assert.equal(
      qualifiesForCustomerDirectoryRead({
        [AppModule.CUSTOMERS]: { canView: true },
      }),
      true,
    );
    assert.equal(
      qualifiesForCustomerDirectoryRead({
        [AppModule.CUSTOMER_POS]: { canView: true },
      }),
      true,
    );
  });

  it("rejects CUSTOMER_POS create/edit alone or empty grants for directory read", () => {
    assert.equal(qualifiesForCustomerDirectoryRead({}), false);
    assert.equal(
      qualifiesForCustomerDirectoryRead({
        [AppModule.CUSTOMERS]: { canCreate: true },
      }),
      false,
    );
    assert.equal(
      qualifiesForCustomerDirectoryRead({
        [AppModule.CUSTOMER_POS]: { canCreate: true, canEdit: true },
      }),
      false,
    );
  });

  it("qualifies CUSTOMERS view/edit or CUSTOMER_POS view for detail read", () => {
    assert.equal(
      qualifiesForCustomerDetailRead({
        [AppModule.CUSTOMERS]: { canView: true },
      }),
      true,
    );
    assert.equal(
      qualifiesForCustomerDetailRead({
        [AppModule.CUSTOMERS]: { canEdit: true },
      }),
      true,
    );
    assert.equal(
      qualifiesForCustomerDetailRead({
        [AppModule.CUSTOMER_POS]: { canView: true },
      }),
      true,
    );
  });

  it("rejects unrelated or empty grants for customer detail read", () => {
    assert.equal(qualifiesForCustomerDetailRead({}), false);
    assert.equal(
      qualifiesForCustomerDetailRead({
        [AppModule.CUSTOMERS]: { canCreate: true },
      }),
      false,
    );
    assert.equal(
      qualifiesForCustomerDetailRead({
        [AppModule.CUSTOMER_POS]: { canCreate: true, canEdit: true },
      }),
      false,
    );
  });
});
