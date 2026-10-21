export type TableDensity = {
  bodySize: number;
  headerSize: number;
  pad: number;
  rowMin: number;
  lineGap: number;
};

export type StandardTableDensity = TableDensity;

/** Compact tables let typical Quotation PDFs remain a single readable page. */
export function resolveTableDensity(
  itemCount: number,
  compact: boolean,
  standard: StandardTableDensity,
): TableDensity {
  if (compact) {
    return {
      bodySize: standard.bodySize,
      headerSize: standard.headerSize,
      pad: 2,
      rowMin: 10,
      lineGap: 0,
    };
  }
  if (itemCount >= 15) {
    return { bodySize: 8, headerSize: 8, pad: 3, rowMin: 14, lineGap: 0.5 };
  }
  if (itemCount >= 8) {
    return { bodySize: 8.5, headerSize: 8.5, pad: 3.5, rowMin: 15, lineGap: 0.75 };
  }
  return {
    ...standard,
  };
}
