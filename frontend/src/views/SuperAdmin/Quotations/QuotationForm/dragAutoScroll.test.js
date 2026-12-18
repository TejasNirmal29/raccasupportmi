import test from "node:test";
import assert from "node:assert/strict";
import {
  computeEdgeScrollDelta,
  DEFAULT_EDGE_PX,
  DEFAULT_MAX_SPEED_PX,
} from "./dragAutoScroll.js";

test("returns 0 when pointer is in the middle of the viewport", () => {
  assert.equal(computeEdgeScrollDelta(400, 800), 0);
  assert.equal(computeEdgeScrollDelta(DEFAULT_EDGE_PX, 800), 0);
  assert.equal(computeEdgeScrollDelta(800 - DEFAULT_EDGE_PX, 800), 0);
});

test("scrolls up (negative) near the top edge, faster closer to 0", () => {
  const nearEdge = computeEdgeScrollDelta(DEFAULT_EDGE_PX - 10, 800);
  const atTop = computeEdgeScrollDelta(0, 800);
  const aboveTop = computeEdgeScrollDelta(-20, 800);

  assert.ok(nearEdge < 0);
  assert.equal(atTop, -DEFAULT_MAX_SPEED_PX);
  assert.equal(aboveTop, -DEFAULT_MAX_SPEED_PX);
  assert.ok(atTop < nearEdge);
});

test("scrolls down (positive) near the bottom edge, faster closer to viewportHeight", () => {
  const nearEdge = computeEdgeScrollDelta(800 - DEFAULT_EDGE_PX + 10, 800);
  const atBottom = computeEdgeScrollDelta(800, 800);
  const belowBottom = computeEdgeScrollDelta(850, 800);

  assert.ok(nearEdge > 0);
  assert.equal(atBottom, DEFAULT_MAX_SPEED_PX);
  assert.equal(belowBottom, DEFAULT_MAX_SPEED_PX);
  assert.ok(atBottom > nearEdge);
});

test("returns 0 for invalid or non-finite inputs", () => {
  assert.equal(computeEdgeScrollDelta(Number.NaN, 800), 0);
  assert.equal(computeEdgeScrollDelta(10, 0), 0);
  assert.equal(computeEdgeScrollDelta(10, -100), 0);
  assert.equal(computeEdgeScrollDelta(10, 800, 0), 0);
  assert.equal(computeEdgeScrollDelta(10, 800, DEFAULT_EDGE_PX, 0), 0);
});
