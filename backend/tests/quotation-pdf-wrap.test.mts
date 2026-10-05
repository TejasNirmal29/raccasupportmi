import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { wrapTextToWidth } from "../src/modules/quotations/pdf/utils/wrapText.mts";

describe("quotation PDF description wrapping", () => {
  it("keeps connectors and arithmetic operators with the following word", () => {
    const description =
      "Cable laying with flexible/pvc pipe (4 points for desktop, 2 points for CCTV, 1 point for printer (This point is 90Mtrs), 1 point for access point) (Avg. Cable length per point - 20 Mtrs; Total - (20 x 7) + 90 = 230 Mtrs laying)";
    const doc = { widthOfString: (value: string) => value.length };

    const lines = wrapTextToWidth(doc, description, 32);
    const renderedText = lines.join(" ").replace(/\u00a0/g, " ");

    assert.equal(renderedText, description);
    assert.ok(lines.some((line) => line.includes("for\u00a0CCTV,")));
    assert.ok(lines.some((line) => line.includes("x\u00a07)")));
    assert.ok(lines.some((line) => line.includes("=\u00a0230")));
  });

  it("falls back to word wrapping when a protected phrase cannot fit", () => {
    const doc = { widthOfString: (value: string) => value.length };

    assert.deepEqual(wrapTextToWidth(doc, "for CCTV", 5), ["for", "CCTV"]);
  });
});
