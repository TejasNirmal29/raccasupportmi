import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let hasTechnicianQuotationPrivilegeChange: typeof import("../src/modules/technician/service.mts")["hasTechnicianQuotationPrivilegeChange"];

before(async () => {
  ({ hasTechnicianQuotationPrivilegeChange } = await import(
    "../src/modules/technician/service.mts"
  ));
});

describe("technician permission session invalidation", () => {
  it("keeps the session when a module role changes", () => {
    const roleUpdate = { orgRoleId: "new-role" };

    assert.equal(
      hasTechnicianQuotationPrivilegeChange(roleUpdate, {
        quotationCanCreate: false,
        quotationCanEdit: false,
        quotationCanExport: false,
      }),
      false,
    );
  });

  it("invalidates the session when a quotation privilege actually changes", () => {
    assert.equal(
      hasTechnicianQuotationPrivilegeChange(
        { quotationCanCreate: true },
        {
          quotationCanCreate: false,
          quotationCanEdit: false,
          quotationCanExport: false,
        },
      ),
      true,
    );
  });
});
