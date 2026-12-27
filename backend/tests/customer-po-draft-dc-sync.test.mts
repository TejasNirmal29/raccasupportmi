import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DeliveryChallanStatus } from "@prisma/client.ts";

process.env.DATABASE_URL ??= "postgresql://user:pass@localhost:5432/test";
const { syncLinkedDraftDeliveryChallansOnPoUpdateInTx } = await import(
  "@modules/customer-pos/service.mts"
);
const { runCreateDeliveryChallanTx, runUpdateDeliveryChallanTx } =
  await import("@modules/delivery-challans/service.mts");

describe("syncLinkedDraftDeliveryChallansOnPoUpdateInTx", () => {
  it("updates linked DRAFT DCs with new customer, shipping snapshots, and PO number/date when shipping was customer-derived", async () => {
    const updateCalls: Array<unknown> = [];
    const oldCustomer = {
      companyName: "Old Corp",
      pocName: "Old Contact",
      pocPhone: "1111111111",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "Old St",
      city: "Mumbai",
      gstNumber: "27OLD1234F1Z5",
    };
    const newCustomer = {
      companyName: "Acme Corp",
      pocName: "Jane Doe",
      pocPhone: "9876543210",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "123 Main St",
      city: "Bengaluru",
      gstNumber: "29ABCDE1234F1Z5",
    };
    const tx = {
      branch: {
        findUnique: async () => ({ code: "MAIN" }),
      },
      deliveryChallan: {
        findFirst: async () => null,
        findMany: async () => [
          {
            id: "dc-1",
            shippingCompanyName: "Old Corp",
            shippingContactName: "Old Contact",
            shippingPhone: "1111111111",
            shippingAddress: "Old St",
            shippingCity: "Mumbai",
            shippingState: null,
            shippingPincode: null,
            shippingGstNumber: "27OLD1234F1Z5",
          },
        ],
        update: async (args: unknown) => {
          updateCalls.push(args);
          return {};
        },
      },
      deliveryChallanSettings: {
        findUnique: async () => null,
      },
      customer: {
        findFirst: async ({ where }: { where: { id: string } }) =>
          where.id === "cust-2" ? newCustomer : oldCustomer,
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    const receivedDate = new Date("2026-12-20T00:00:00.000Z");
    await syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
      customerPoId: "po-1",
      customerChanged: true,
      previousCustomerId: "cust-1",
      nextCustomerId: "cust-2",
      poNumber: "PO-2026-999",
      receivedDate,
    });

    assert.equal(updateCalls.length, 1);
    assert.deepEqual(updateCalls[0], {
      where: { id: "dc-1" },
      data: {
        customerId: "cust-2",
        shippingCompanyName: "Acme Corp",
        shippingContactName: "Jane Doe",
        shippingPhone: "9876543210",
        shippingAddress: "123 Main St",
        shippingCity: "Bengaluru",
        shippingGstNumber: "29ABCDE1234F1Z5",
        customerPoNumber: "PO-2026-999",
        customerPoDate: receivedDate,
      },
    });
  });

  it("preserves custom shipping overrides on linked DRAFT DCs when changing PO customer", async () => {
    const updateCalls: Array<unknown> = [];
    const oldCustomer = {
      companyName: "Old Corp",
      pocName: "Old Contact",
      pocPhone: "1111111111",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "Old St",
      city: "Mumbai",
      gstNumber: "27OLD1234F1Z5",
    };
    const newCustomer = {
      companyName: "Acme Corp",
      pocName: "Jane Doe",
      pocPhone: "9876543210",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "123 Main St",
      city: "Bengaluru",
      gstNumber: "29ABCDE1234F1Z5",
    };
    const tx = {
      branch: {
        findUnique: async () => ({ code: "MAIN" }),
      },
      deliveryChallan: {
        findFirst: async () => null,
        findMany: async () => [
          {
            id: "dc-custom",
            shippingCompanyName: "Custom Warehouse",
            shippingContactName: "Site Manager",
            shippingPhone: "9999999999",
            shippingAddress: "Warehouse 9",
            shippingCity: "Pune",
            shippingState: "MH",
            shippingPincode: "411001",
            shippingGstNumber: "27OLD1234F1Z5",
          },
        ],
        update: async (args: unknown) => {
          updateCalls.push(args);
          return {};
        },
      },
      deliveryChallanSettings: {
        findUnique: async () => null,
      },
      customer: {
        findFirst: async ({ where }: { where: { id: string } }) =>
          where.id === "cust-2" ? newCustomer : oldCustomer,
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    await syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
      customerPoId: "po-1",
      customerChanged: true,
      previousCustomerId: "cust-1",
      nextCustomerId: "cust-2",
    });

    assert.equal(updateCalls.length, 1);
    assert.deepEqual(updateCalls[0], {
      where: { id: "dc-custom" },
      data: {
        customerId: "cust-2",
      },
    });
  });

  it("refreshes the six derived shipping fields without overwriting populated shippingState or shippingPincode", async () => {
    const updateCalls: Array<unknown> = [];
    const oldCustomer = {
      companyName: "Old Corp",
      pocName: "Old Contact",
      pocPhone: "1111111111",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "Old St",
      city: "Mumbai",
      gstNumber: "27OLD1234F1Z5",
    };
    const newCustomer = {
      companyName: "Acme Corp",
      pocName: "Jane Doe",
      pocPhone: "9876543210",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "123 Main St",
      city: "Bengaluru",
      gstNumber: "29ABCDE1234F1Z5",
    };
    const tx = {
      deliveryChallan: {
        findFirst: async () => null,
        findMany: async () => [
          {
            id: "dc-with-state-pin",
            shippingCompanyName: "Old Corp",
            shippingContactName: "Old Contact",
            shippingPhone: "1111111111",
            shippingAddress: "Old St",
            shippingCity: "Mumbai",
            shippingState: "MH",
            shippingPincode: "400001",
            shippingGstNumber: "27OLD1234F1Z5",
          },
        ],
        update: async (args: unknown) => {
          updateCalls.push(args);
          return {};
        },
      },
      customer: {
        findFirst: async ({ where }: { where: { id: string } }) =>
          where.id === "cust-2" ? newCustomer : oldCustomer,
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    const receivedDate = new Date("2026-12-20T00:00:00.000Z");
    await syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
      customerPoId: "po-1",
      customerChanged: true,
      previousCustomerId: "cust-1",
      nextCustomerId: "cust-2",
      poNumber: "PO-2026-999",
      receivedDate,
    });

    assert.equal(updateCalls.length, 1);
    assert.deepEqual(updateCalls[0], {
      where: { id: "dc-with-state-pin" },
      data: {
        customerId: "cust-2",
        shippingCompanyName: "Acme Corp",
        shippingContactName: "Jane Doe",
        shippingPhone: "9876543210",
        shippingAddress: "123 Main St",
        shippingCity: "Bengaluru",
        shippingGstNumber: "29ABCDE1234F1Z5",
        customerPoNumber: "PO-2026-999",
        customerPoDate: receivedDate,
      },
    });
  });

  it("preserves custom shippingAddress override when other derived fields match previous customer", async () => {
    const updateCalls: Array<unknown> = [];
    const oldCustomer = {
      companyName: "Old Corp",
      pocName: "Old Contact",
      pocPhone: "1111111111",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "Old St",
      city: "Mumbai",
      gstNumber: "27OLD1234F1Z5",
    };
    const newCustomer = {
      companyName: "Acme Corp",
      pocName: "Jane Doe",
      pocPhone: "9876543210",
      secondaryPocName: null,
      secondaryPocPhone: null,
      address: "123 Main St",
      city: "Bengaluru",
      gstNumber: "29ABCDE1234F1Z5",
    };
    const tx = {
      deliveryChallan: {
        findFirst: async () => null,
        findMany: async () => [
          {
            id: "dc-custom-addr",
            shippingCompanyName: "Old Corp",
            shippingContactName: "Old Contact",
            shippingPhone: "1111111111",
            shippingAddress: "Custom Site Warehouse 9",
            shippingCity: "Mumbai",
            shippingState: "MH",
            shippingPincode: "400001",
            shippingGstNumber: "27OLD1234F1Z5",
          },
        ],
        update: async (args: unknown) => {
          updateCalls.push(args);
          return {};
        },
      },
      customer: {
        findFirst: async ({ where }: { where: { id: string } }) =>
          where.id === "cust-2" ? newCustomer : oldCustomer,
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    const receivedDate = new Date("2026-12-20T00:00:00.000Z");
    await syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
      customerPoId: "po-1",
      customerChanged: true,
      previousCustomerId: "cust-1",
      nextCustomerId: "cust-2",
      poNumber: "PO-2026-999",
      receivedDate,
    });

    assert.equal(updateCalls.length, 1);
    assert.deepEqual(updateCalls[0], {
      where: { id: "dc-custom-addr" },
      data: {
        customerId: "cust-2",
        customerPoNumber: "PO-2026-999",
        customerPoDate: receivedDate,
      },
    });
  });

  it("rejects soft-deleted customer in PO reassignment", async () => {
    const tx = {
      branch: {
        findUnique: async () => ({ code: "MAIN" }),
      },
      deliveryChallan: {
        findFirst: async () => null,
      },
      deliveryChallanSettings: {
        findUnique: async () => null,
      },
      customer: {
        findFirst: async ({ where }: { where: { isActive?: boolean } }) => {
          assert.equal(where.isActive, true);
          return null;
        },
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    await assert.rejects(
      () =>
        syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
          customerPoId: "po-1",
          customerChanged: true,
          previousCustomerId: "cust-1",
          nextCustomerId: "cust-deleted",
        }),
      (err: any) => {
        assert.equal(err?.statusCode, 404, err?.message);
        return true;
      },
    );
  });

  it("blocks customer change with 409 when any non-draft linked DC exists", async () => {
    let updateManyCalled = false;
    const tx = {
      branch: {
        findUnique: async () => ({ code: "MAIN" }),
      },
      deliveryChallan: {
        findFirst: async () => ({ id: "dc-1", dcNo: "DC-001" }),
        updateMany: async () => {
          updateManyCalled = true;
          return { count: 0 };
        },
      },
      deliveryChallanSettings: {
        findUnique: async () => null,
      },
      customer: {
        findFirst: async () => null,
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    await assert.rejects(
      () =>
        syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
          customerPoId: "po-1",
          customerChanged: true,
          nextCustomerId: "cust-2",
        }),
      (err: any) => {
        assert.equal(err?.statusCode, 409);
        assert.match(err?.message ?? "", /non-draft Delivery Challans.*DC-001/);
        return true;
      },
    );
    assert.equal(updateManyCalled, false);
  });

  it("syncs PO number/date on linked DRAFT DCs even when customer did not change", async () => {
    const updateManyCalls: Array<unknown> = [];
    const tx = {
      branch: {
        findUnique: async () => ({ code: "MAIN" }),
      },
      deliveryChallan: {
        findFirst: async () => null,
        updateMany: async (args: unknown) => {
          updateManyCalls.push(args);
          return { count: 1 };
        },
      },
      deliveryChallanSettings: {
        findUnique: async () => null,
      },
      customer: {
        findFirst: async () => null,
      },
    } as unknown as Parameters<
      typeof syncLinkedDraftDeliveryChallansOnPoUpdateInTx
    >[0];

    await syncLinkedDraftDeliveryChallansOnPoUpdateInTx(tx, {
      customerPoId: "po-1",
      customerChanged: false,
      nextCustomerId: "cust-1",
      poNumber: "PO-UPDATED",
    });

    assert.equal(updateManyCalls.length, 1);
    assert.deepEqual(updateManyCalls[0], {
      where: {
        customerPoId: "po-1",
        isDeleted: false,
        status: DeliveryChallanStatus.DRAFT,
      },
      data: {
        customerPoNumber: "PO-UPDATED",
      },
    });
  });

  it("rejects soft-deleted customer in DC customer resolution", async () => {
    const baseTx = {
      $executeRaw: async () => 0,
      customer: {
        findFirst: async ({ where }: { where: { isActive?: boolean } }) => {
          assert.equal(where.isActive, true);
          return null;
        },
      },
    };
    const tx = new Proxy(baseTx, {
      get(target, prop) {
        if (prop in target) return (target as any)[prop];
        return {
          findUnique: async () => null,
          findFirst: async () => null,
          upsert: async () => ({}),
          create: async () => ({}),
          update: async () => ({}),
        };
      },
    }) as unknown as Parameters<typeof runCreateDeliveryChallanTx>[0];

    await assert.rejects(
      () =>
        runCreateDeliveryChallanTx(
          tx,
          {
            dto: {
              dcNo: "DC-001",
              customerId: "cust-deleted",
              challanDate: new Date("2026-12-20T00:00:00.000Z"),
              lines: [],
            } as any,
            branchId: "branch-1",
            createdById: "user-1",
            lines: [],
          },
          {
            validatePoFulfillment: async () => {},
            lockCounter: async () => {},
            generateDcNo: async () => "DC-001",
            assertUniqueDcNo: async () => {},
          } as any,
        ),
      (err: any) => {
        assert.equal(err?.statusCode, 404, err?.message);
        return true;
      },
    );
  });

  it("locks PO header before DC row in runUpdateDeliveryChallanTx", async () => {
    const lockOrder: string[] = [];
    const tx = {
      $queryRaw: async () => {
        lockOrder.push("PO");
        return [{ id: "po-1" }];
      },
      branch: {
        findUnique: async () => ({ code: "MAIN" }),
      },
      deliveryChallan: {
        findFirst: async () => ({ id: "dc-1", customerPoId: "po-1" }),
        update: async () => ({ id: "dc-1" }),
      },
    } as unknown as Parameters<typeof runUpdateDeliveryChallanTx>[0];

    await runUpdateDeliveryChallanTx(
      tx,
      {
        id: "dc-1",
        dto: {} as any,
        branchId: "branch-1",
        lines: null,
      },
      {
        lockDc: async () => {
          lockOrder.push("DC");
          return {
            id: "dc-1",
            status: DeliveryChallanStatus.DRAFT,
            customerPoId: "po-1",
            customerId: "cust-1",
            branchId: "branch-1",
            lineItems: [],
          } as any;
        },
        validatePoFulfillment: async () => {},
      },
    );

    assert.deepEqual(lockOrder, ["PO", "DC"]);
  });
});
