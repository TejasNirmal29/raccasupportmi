import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildProductSourcingNoteWhere,
  mapProductSourcingNoteRows,
} from "../src/modules/quotations/sourcing-notes.mts";
import { ProductSourcingNotesQueryDto } from "../src/modules/quotations/dto.mts";

describe("quotation product sourcing-note history", () => {
  it("accepts the migration-seeded Main branch ID", () => {
    assert.deepEqual(
      ProductSourcingNotesQueryDto.parse({ branchId: "branch_main_default" }),
      { branchId: "branch_main_default" },
    );
  });

  it("scopes references by product, accessible branches, owner, and current quote", () => {
    const where = buildProductSourcingNoteWhere({
      productId: "product-id",
      branchId: { in: ["branch-1", "branch-2"] },
      createdByTechId: "technician-id",
      excludeQuotationId: "current-quote-id",
    });

    assert.deepEqual(where, {
      productId: "product-id",
      OR: [
        { internalNote: { not: null } },
        { purchasePrice: { not: null } },
      ],
      quotation: {
        is: {
          isDeleted: false,
          branchId: { in: ["branch-1", "branch-2"] },
          createdByTechId: "technician-id",
          id: { not: "current-quote-id" },
        },
      },
    });
  });

  it("keeps price-only and note-only rows, omits blank+null rows, converts prices, and bounds history", () => {
    const rows = [
      {
        internalNote: "  Vendor A — cost breakdown  ",
        purchasePrice: { toString: () => "1250.50" },
        updatedAt: new Date("2026-10-03T00:00:00.000Z"),
        quotation: {
          quoteNo: "QUO-0004",
          issueDate: new Date("2026-10-03T00:00:00.000Z"),
        },
      },
      {
        internalNote: "   ",
        purchasePrice: { toString: () => "980.25" },
        updatedAt: new Date("2026-10-02T00:00:00.000Z"),
        quotation: {
          quoteNo: "QUO-0003",
          issueDate: new Date("2026-10-02T00:00:00.000Z"),
        },
      },
      {
        internalNote: "   ",
        purchasePrice: null,
        updatedAt: new Date("2026-10-01T00:00:00.000Z"),
        quotation: {
          quoteNo: "QUO-0002",
          issueDate: new Date("2026-10-01T00:00:00.000Z"),
        },
      },
      {
        internalNote: "Notes only",
        purchasePrice: null,
        updatedAt: new Date("2026-09-01T00:00:00.000Z"),
        quotation: {
          quoteNo: "QUO-0001",
          issueDate: new Date("2026-09-01T00:00:00.000Z"),
        },
      },
    ];

    assert.deepEqual(mapProductSourcingNoteRows(rows, 3), [
      {
        note: "Vendor A — cost breakdown",
        purchasePrice: 1250.5,
        quoteNo: "QUO-0004",
        issueDate: new Date("2026-10-03T00:00:00.000Z"),
        updatedAt: new Date("2026-10-03T00:00:00.000Z"),
      },
      {
        note: null,
        purchasePrice: 980.25,
        quoteNo: "QUO-0003",
        issueDate: new Date("2026-10-02T00:00:00.000Z"),
        updatedAt: new Date("2026-10-02T00:00:00.000Z"),
      },
      {
        note: "Notes only",
        purchasePrice: null,
        quoteNo: "QUO-0001",
        issueDate: new Date("2026-09-01T00:00:00.000Z"),
        updatedAt: new Date("2026-09-01T00:00:00.000Z"),
      },
    ]);

    assert.equal(mapProductSourcingNoteRows(rows, 2).length, 2);
  });
});
