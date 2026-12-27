import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const viewSource = readFileSync(join(here, "QuotationView", "index.jsx"), "utf8");
const exportSource = readFileSync(join(here, "QuotationExportButtons.jsx"), "utf8");

describe("QuotationView action menu simplification", () => {
  it("keeps Edit visible and moves PDF/Excel exports into the three-dot dropdown", () => {
    assert.ok(!viewSource.includes("<QuotationExportButtons"));
    assert.ok(viewSource.includes("useQuotationExport"));
    assert.ok(viewSource.includes("MoreOutlined"));
    assert.ok(viewSource.includes('aria-label="Quotation actions"'));
    assert.ok(viewSource.includes("Edit\n              </Button>") || viewSource.includes(">\n                Edit\n"));
    assert.ok(viewSource.includes('label: "Quotation PDF"'));
    assert.ok(viewSource.includes('label: "Proforma Invoice PDF"'));
    assert.ok(viewSource.includes('label: "Excel"'));
  });

  it("preserves QuotationExportButtons default export for list callers", () => {
    assert.ok(exportSource.includes("export function useQuotationExport"));
    assert.ok(exportSource.includes("export default function QuotationExportButtons"));
  });
});
