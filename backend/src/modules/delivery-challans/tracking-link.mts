type CourierCode =
  | "SELF" | "BLUEDART" | "MARK_EXPRESS" | "SHREE_MARUTI" | "ANJALI_COURIERS"
  | "TIRUPATHI" | "KALAYATAN_CARGO" | "DTDC" | "INDIA_POST"
  | "DHL_EXPRESS" | "FEDEX" | "UPS" | "DELHIVERY" | "GATI"
  | "SAFEXPRESS" | "TCI_EXPRESS" | "PROFESSIONAL_COURIERS"
  | "TRACKON" | "XPRESSBEES" | "EKART" | "SHADOWFAX"
  | "VRL_LOGISTICS" | "ALLCARGO" | "OTHERS";

const TRACKING_PAGES: Record<Exclude<CourierCode, "OTHERS" | "SELF">, string> = {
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

const DOCKET_QUERY_COURIERS = new Set<CourierCode>([
  "BLUEDART", "SHREE_MARUTI", "DTDC", "DHL_EXPRESS", "FEDEX", "UPS",
  "GATI", "XPRESSBEES",
]);

export function buildCourierTrackingLink(
  courier: CourierCode,
  docketNumber: string,
): string | null {
  if (courier === "OTHERS" || courier === "SELF") return null;
  const page = TRACKING_PAGES[courier];
  if (!page) return null;
  if (!DOCKET_QUERY_COURIERS.has(courier)) return page;
  return `${page}${encodeURIComponent(docketNumber.trim())}`;
}
