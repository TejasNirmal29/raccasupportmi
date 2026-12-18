export const DEFAULT_EDGE_PX = 72;
export const DEFAULT_MAX_SPEED_PX = 18;

/**
 * Compute vertical scroll delta (px per animation frame) when a dragged
 * pointer is within `edgePx` of the top or bottom of the viewport.
 * Returns 0 when outside both edge zones or when inputs are invalid.
 */
export function computeEdgeScrollDelta(
  clientY,
  viewportHeight,
  edgePx = DEFAULT_EDGE_PX,
  maxSpeedPx = DEFAULT_MAX_SPEED_PX,
) {
  if (
    !Number.isFinite(clientY) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0 ||
    !Number.isFinite(edgePx) ||
    edgePx <= 0 ||
    !Number.isFinite(maxSpeedPx) ||
    maxSpeedPx <= 0
  ) {
    return 0;
  }

  if (clientY < edgePx) {
    const ratio = Math.min(1, Math.max(0, (edgePx - clientY) / edgePx));
    return -Math.round(ratio * maxSpeedPx);
  }

  const bottomEdgeStart = viewportHeight - edgePx;
  if (clientY > bottomEdgeStart) {
    const ratio = Math.min(1, Math.max(0, (clientY - bottomEdgeStart) / edgePx));
    return Math.round(ratio * maxSpeedPx);
  }

  return 0;
}
