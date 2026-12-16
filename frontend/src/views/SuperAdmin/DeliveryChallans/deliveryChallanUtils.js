import dayjs from "dayjs";


export const DC_STATUS_COLORS = {
  DRAFT: "default",
  DISPATCHED: "success",
  CLOSED: "purple",
  CANCELLED: "error",
};

export const DC_STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "CLOSED", label: "Closed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const DC_STATUS_LABELS = Object.fromEntries(
  DC_STATUS_OPTIONS.map(({ value, label }) => [value, label]),
);

export function getDcDisplayStatus(dc) {
  return dc?.status === "DISPATCHED" && dc?.podStatus === "RECEIVED"
    ? "CLOSED"
    : dc?.status;
}

export function getDcStatusHint(dc) {
  const status = getDcDisplayStatus(dc);
  if (status === "DRAFT") return "Ready to dispatch";
  if (status === "DISPATCHED") {
    return dc?.podDueDate
      ? `Signed POD due ${formatDcDate(dc.podDueDate)}`
      : "Waiting for signed POD";
  }
  if (status === "CLOSED") {
    return dc?.podReceivedAt
      ? `Signed POD received ${formatDcDate(dc.podReceivedAt)}`
      : "Signed POD received";
  }
  if (status === "CANCELLED") return "No further action required";
  return "";
}

export const DC_REMARK_OPTIONS = [
  { value: "REGULAR_SALES", label: "Regular Sales" },
  { value: "DEMO", label: "Demo" },
  { value: "RETURN", label: "Return" },
  { value: "REPLACEMENT", label: "Replacement" },
  { value: "STOCK_TRANSFER", label: "Stock Transfer" },
  { value: "OTHERS", label: "Others" },
];

export const DC_REMARK_LABEL = Object.fromEntries(
  DC_REMARK_OPTIONS.map(({ value, label }) => [value, label]),
);

export const DC_DEFAULT_ACKNOWLEDGMENT =
  "Received the above mentioned goods in good order & condition.";

export function isDcEditable(status) {
  return status === "DRAFT";
}

export function isDcNoEditable(status) {
  return status === "DRAFT" || status === "DISPATCHED";
}

export function formatDcBranchLabel(branch) {
  if (!branch) return "—";
  return branch.name || branch.code || "—";
}

export function formatDcDisplay(branch, dcNo) {
  return `${formatDcBranchLabel(branch)} · ${dcNo || "—"}`;
}

export function formatDcDate(value) {
  if (!value) return "—";
  return dayjs(value).format("DD-MMM-YYYY");
}

export function toDcDatePayload(value) {
  return value?.format ? value.format("YYYY-MM-DD") : value;
}

export function parseSerialLines(raw) {
  return String(raw || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const EMPTY_DC_LINE = {
  productId: null,
  description: undefined,
  sku: undefined,
  hsnSac: undefined,
  uom: "No.",
  quantity: 1,
  unitPrice: undefined,
  remark: "REGULAR_SALES",
  remarkOther: undefined,
  serialMode: "manual",
  inventorySerials: [],
  manualSerialText: "",
};

export function getAvailablePoPrefillLines(
  poPrefillLines = [],
  currentLineItems = [],
) {
  const selectedIds = new Set(
    (currentLineItems || [])
      .map((item) => item?.customerPoLineId)
      .filter(Boolean),
  );
  return (poPrefillLines || []).filter(
    (line) =>
      line?.customerPoLineId &&
      Number(line.remainingQty ?? 0) > 0 &&
      !selectedIds.has(line.customerPoLineId),
  );
}

export function mapPoPrefillLineToDcLine(line, dcSettings) {
  const defaultUom = dcSettings?.defaultUom || "No.";
  const defaultRemark = dcSettings?.defaultRemark || "REGULAR_SALES";
  const remaining = Number(line.remainingQty ?? 0);
  return {
    ...EMPTY_DC_LINE,
    customerPoLineId: line.customerPoLineId || undefined,
    orderedQty: line.orderedQty,
    dispatchedQty: line.dispatchedQty,
    remainingQty: line.remainingQty,
    productId: line.productId || undefined,
    productName: line.productName || line.description || "",
    description: line.description || "",
    sku: line.sku || "",
    hsnSac: line.hsnSac || "",
    uom: line.uom || defaultUom,
    quantity: Math.min(Number(line.quantity || remaining || 1), remaining),
    remark: defaultRemark,
  };
}

export function mapDcLineItemsPayload(items = []) {
  return items.map((item, index) => {
    const serials =
      item.serialMode === "inventory"
        ? (item.inventorySerials || []).map((serial) => ({
            inventorySerialId: serial.value || serial.id || serial.inventorySerialId,
            serialNumber: serial.label || serial.serialNumber,
          }))
        : parseSerialLines(item.manualSerialText).map((serialNumber) => ({
            serialNumber,
          }));

    // Unified "SKU / HSN" form field maps to both columns for PDF/export.
    const code = item.sku?.trim() || item.hsnSac?.trim() || null;

    return {
      sortOrder: index,
      description: item.description?.trim(),
      sku: code,
      hsnSac: code,
      uom: item.uom?.trim() || null,
      quantity: Number(item.quantity) || 0,
      unitPrice:
        item.unitPrice === undefined || item.unitPrice === null
          ? null
          : Number(item.unitPrice),
      productId: item.productId || null,
      customerPoLineId: item.customerPoLineId || null,
      remark: item.remark || "REGULAR_SALES",
      remarkOther:
        item.remark === "OTHERS" ? item.remarkOther?.trim() || null : null,
      serials,
    };
  });
}
const COURIER_TRACKING_PAGES = {
  BLUEDART: "https://www.bluedart.com/web/guest/trackdartresult?trackFor=1&trackNo=",
  MARK_EXPRESS: "https://markexpress.co.in/",
  SHREE_MARUTI: "https://www.shreemaruti.com/track-your-shipment/?tracking_id=",
  ANJALI_COURIERS: "https://www.anjalicourier.com/",
  TIRUPATHI: "https://www.shreetirupaticourier.net/CustLogin.aspx",
  KALAYATAN_CARGO: "https://kalayatancargo.com/",
  DTDC: "https://www.dtdc.com/track-your-shipment/?awb=",
  INDIA_POST: "https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx",
  DHL_EXPRESS: "https://www.dhl.com/in-en/home/tracking.html?tracking-id=",
  FEDEX: "https://www.fedex.com/fedextrack/?trknbr=",
  UPS: "https://www.ups.com/track?tracknum=",
  DELHIVERY: "https://www.delhivery.com/tracking",
  GATI: "https://www.gati.com/gems_order_track2.jsp?dktNo=",
  SAFEXPRESS: "https://www.safexpress.com/",
  TCI_EXPRESS: "https://www.tciexpress.in/trackingdocket.aspx",
  PROFESSIONAL_COURIERS: "https://www.tpcindia.com/default.aspx",
  TRACKON: "https://trackon.in/courier-tracking",
  XPRESSBEES: "https://www.xpressbees.com/track?isawb=Yes&trackid=",
  EKART: "https://www.ekartlogistics.in/track-order",
  SHADOWFAX: "https://www.shadowfax.in/track",
  VRL_LOGISTICS: "https://vrlgroup.in/Tracking/TrackShipment",
  ALLCARGO: "https://www.allcargologistics.com/track-shipment",
};

const COURIERS_WITH_DOCKET_URL = new Set([
  "BLUEDART", "SHREE_MARUTI", "DTDC", "DHL_EXPRESS", "FEDEX", "UPS",
  "GATI", "XPRESSBEES",
]);

export function buildCourierTrackingLink(courier, docketNumber = "") {
  if (courier === "SELF") return "";
  const page = COURIER_TRACKING_PAGES[courier];
  if (!page) return "";
  if (!COURIERS_WITH_DOCKET_URL.has(courier) || !docketNumber.trim()) return page;
  return `${page}${encodeURIComponent(docketNumber.trim())}`;
}
