import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const apiSource = readFileSync(join(here, "quotationApi.js"), "utf8");

function extractTagCallback(endpointName, propName) {
  const endpointStart = apiSource.indexOf(`${endpointName}:`);
  assert.notEqual(endpointStart, -1, `Endpoint ${endpointName} not found`);

  const propStart = apiSource.indexOf(`${propName}:`, endpointStart);
  assert.notEqual(propStart, -1, `${propName} not found on ${endpointName}`);

  const arrowStart = apiSource.indexOf("(", propStart);
  const blockEnd = apiSource.indexOf("],", arrowStart);
  assert.notEqual(blockEnd, -1, `End of ${propName} array not found on ${endpointName}`);

  const fnSource = apiSource.slice(arrowStart, blockEnd + 1);
  return new Function(`return (${fnSource});`)();
}

describe("quotationApi timeline cache invalidation", () => {
  it("updateQuotation invalidates the timeline and history tags provided by getQuotationTimeline", () => {
    const quotationId = "q-123";
    const getTimelineTags = extractTagCallback("getQuotationTimeline", "providesTags");
    const getHistoryTags = extractTagCallback("getQuotationHistory", "providesTags");
    const getUpdateInvalidations = extractTagCallback("updateQuotation", "invalidatesTags");

    const timelineTags = getTimelineTags(undefined, undefined, quotationId);
    const historyTags = getHistoryTags(undefined, undefined, quotationId);
    const invalidatedTags = getUpdateInvalidations(undefined, undefined, { id: quotationId });

    assert.ok(timelineTags.length > 0, "getQuotationTimeline should provide tags");
    for (const tag of timelineTags) {
      assert.ok(
        invalidatedTags.some((t) => t.type === tag.type && t.id === tag.id),
        `Expected updateQuotation to invalidate timeline tag ${JSON.stringify(tag)}`,
      );
    }
    for (const tag of historyTags) {
      assert.ok(
        invalidatedTags.some((t) => t.type === tag.type && t.id === tag.id),
        `Expected updateQuotation to invalidate history tag ${JSON.stringify(tag)}`,
      );
    }
  });
});
