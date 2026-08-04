import { SPACING } from "../constants/index.mts";
import { ensureSpace } from "./pagination.mts";
import type { PDFDoc, RedrawPageTop } from "../types.mts";

export type LayoutState = {
  doc: PDFDoc;
  y: number;
  pageW: number;
  redrawPageTop: RedrawPageTop;
};

export function createLayoutState(
  doc: PDFDoc,
  y: number,
  pageW: number,
  redrawPageTop: RedrawPageTop,
): LayoutState {
  return { doc, y, pageW, redrawPageTop };
}

/**
 * Measure → ensure space → render a body block.
 */
export function renderBlock(
  state: LayoutState,
  measureHeight: (doc: PDFDoc) => number,
  render: (doc: PDFDoc, startY: number) => number,
  gapAfter: number = SPACING.blockGap,
): LayoutState {
  const contentH = measureHeight(state.doc);
  const y = ensureSpace(
    state.doc,
    state.y,
    contentH + gapAfter,
    state.redrawPageTop,
  );
  const bottomY = render(state.doc, y);
  return { ...state, y: bottomY + gapAfter };
}
