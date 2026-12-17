import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "@prisma/client.ts";
import {
  planProductPurchasePriceSync,
  syncProductPurchasePricesInTx,
} from "../src/modules/quotations/product-purchase-price-sync.mts";

test("new quote plans sync for non-null purchasePrice and ignores null/missing productId", () => {
  const plan = planProductPurchasePriceSync([
    { productId: "prod-1", purchasePrice: 1200 },
    { productId: "prod-2", purchasePrice: null },
    { productId: null, purchasePrice: 500 },
    { productId: "   ", purchasePrice: 300 },
    { productId: "prod-3", purchasePrice: 0 },
  ]);

  assert.deepEqual(plan, [
    { productId: "prod-1", purchasePrice: 1200 },
    { productId: "prod-3", purchasePrice: 0 },
  ]);
});

test("new quote with duplicate product uses deterministic last quote-line order", () => {
  const plan = planProductPurchasePriceSync([
    { productId: "prod-1", purchasePrice: 100 },
    { productId: "prod-1", purchasePrice: 150 },
    { productId: "prod-1", purchasePrice: null },
  ]);

  assert.deepEqual(plan, [{ productId: "prod-1", purchasePrice: 150 }]);
});

test("edit quote with unchanged purchasePrice does not sync", () => {
  const plan = planProductPurchasePriceSync(
    [{ productId: "prod-1", purchasePrice: 100 }],
    [{ productId: "prod-1", purchasePrice: 100 }],
  );

  assert.deepEqual(plan, []);
});

test("edit quote with changed purchasePrice syncs the new value", () => {
  const plan = planProductPurchasePriceSync(
    [{ productId: "prod-1", purchasePrice: 125 }],
    [{ productId: "prod-1", purchasePrice: 100 }],
  );

  assert.deepEqual(plan, [{ productId: "prod-1", purchasePrice: 125 }]);
});

test("edit quote with product switch syncs new product and leaves old product untouched", () => {
  const plan = planProductPurchasePriceSync(
    [{ productId: "prod-2", purchasePrice: 200 }],
    [{ productId: "prod-1", purchasePrice: 200 }],
  );

  assert.deepEqual(plan, [{ productId: "prod-2", purchasePrice: 200 }]);
});

test("edit quote with duplicate product syncs only changed value and uses last changed line order", () => {
  const planOneChanged = planProductPurchasePriceSync(
    [
      { productId: "prod-1", purchasePrice: 100 },
      { productId: "prod-1", purchasePrice: 130 },
    ],
    [
      { productId: "prod-1", purchasePrice: 100 },
      { productId: "prod-1", purchasePrice: 100 },
    ],
  );

  assert.deepEqual(planOneChanged, [
    { productId: "prod-1", purchasePrice: 130 },
  ]);

  const planMultipleChanged = planProductPurchasePriceSync(
    [
      { productId: "prod-1", purchasePrice: 110 },
      { productId: "prod-1", purchasePrice: 140 },
    ],
    [{ productId: "prod-1", purchasePrice: 100 }],
  );

  assert.deepEqual(planMultipleChanged, [
    { productId: "prod-1", purchasePrice: 140 },
  ]);
});

test("edit quote with null purchasePrice does not clear catalog price", () => {
  const plan = planProductPurchasePriceSync(
    [{ productId: "prod-1", purchasePrice: null }],
    [{ productId: "prod-1", purchasePrice: 100 }],
  );

  assert.deepEqual(plan, []);
});

test("edit quote with unchanged Decimal-like historical purchasePrice does not plan sync", () => {
  const plan = planProductPurchasePriceSync(
    [{ productId: "prod-1", purchasePrice: 100 }],
    [{ productId: "prod-1", purchasePrice: { toNumber: () => 100 } }],
  );

  assert.deepEqual(plan, []);
});

test("edit quote with changed Decimal-like historical purchasePrice detects change and plans sync", () => {
  const plan = planProductPurchasePriceSync(
    [{ productId: "prod-1", purchasePrice: 125 }],
    [{ productId: "prod-1", purchasePrice: { toNumber: () => 100 } }],
  );

  assert.deepEqual(plan, [{ productId: "prod-1", purchasePrice: 125 }]);
});

test("syncProductPurchasePricesInTx updates changed active non-deleted product and returns audit snapshot", async () => {
  let capturedWhere: unknown;
  const updates: Array<{ where: unknown; data: unknown }> = [];

  const fakeTx = {
    product: {
      async findMany(args: { where: unknown }) {
        capturedWhere = args.where;
        return [
          {
            id: "prod-1",
            name: "Widget A",
            purchasePrice: 100,
          },
        ];
      },
      async update(args: { where: unknown; data: unknown }) {
        updates.push(args);
        return args;
      },
    },
  } as unknown as Prisma.TransactionClient;

  const changes = await syncProductPurchasePricesInTx(fakeTx, [
    { productId: "prod-1", purchasePrice: 150 },
  ]);

  assert.deepEqual(capturedWhere, {
    id: { in: ["prod-1"] },
    isActive: true,
    deletedAt: null,
  });
  assert.deepEqual(updates, [
    {
      where: { id: "prod-1" },
      data: { purchasePrice: 150 },
    },
  ]);
  assert.deepEqual(changes, [
    {
      productId: "prod-1",
      productName: "Widget A",
      oldPurchasePrice: 100,
      newPurchasePrice: 150,
    },
  ]);
});

test("syncProductPurchasePricesInTx skips unchanged prices and absent or soft-deleted products", async () => {
  const updates: Array<{ where: unknown; data: unknown }> = [];
  const catalog = [
    {
      id: "prod-unchanged",
      name: "Unchanged",
      purchasePrice: 200,
      isActive: true,
      deletedAt: null,
    },
    {
      id: "prod-deleted",
      name: "Soft Deleted",
      purchasePrice: 100,
      isActive: true,
      deletedAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "prod-inactive",
      name: "Inactive",
      purchasePrice: 100,
      isActive: false,
      deletedAt: null,
    },
  ];

  const fakeTx = {
    product: {
      async findMany(args: {
        where: { id: { in: string[] }; isActive?: boolean; deletedAt?: null };
      }) {
        const ids = new Set(args.where.id.in);
        return catalog
          .filter(
            (p) =>
              ids.has(p.id) &&
              (args.where.isActive === undefined ||
                p.isActive === args.where.isActive) &&
              (args.where.deletedAt === undefined ||
                p.deletedAt === args.where.deletedAt),
          )
          .map(({ id, name, purchasePrice }) => ({ id, name, purchasePrice }));
      },
      async update(args: { where: unknown; data: unknown }) {
        updates.push(args);
        return args;
      },
    },
  } as unknown as Prisma.TransactionClient;

  const changes = await syncProductPurchasePricesInTx(fakeTx, [
    { productId: "prod-unchanged", purchasePrice: 200 },
    { productId: "prod-deleted", purchasePrice: 250 },
    { productId: "prod-inactive", purchasePrice: 300 },
    { productId: "prod-missing", purchasePrice: 400 },
  ]);

  assert.deepEqual(updates, []);
  assert.deepEqual(changes, []);
});


