export interface PurchaseOrderPdfLineItem {
  id: string;
  sortOrder: number;
  lineType: string;
  description: string;
  sku: string | null;
  uom: string | null;
  hsnSac: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxableAmount: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
}

export interface PurchaseOrderExportContext {
  po: {
    id: string;
    poNo: string;
    status: string;
    issueDate: Date;
    validUntil: Date;
    placeOfSupply: string | null;
    isInterState: boolean;
    gstEnabled: boolean;
    showSkuHsn: boolean;
    showDiscount: boolean;
    sellerCompanyName: string | null;
    sellerAddress: string | null;
    sellerCity: string | null;
    sellerState: string | null;
    sellerPincode: string | null;
    sellerGstin: string | null;
    termsCategory: string | null;
    terms: string | null;
    notes: string | null;
    subtotal: number;
    discountTotal: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxTotal: number;
    grandTotal: number;
    billingCompanyName: string | null;
    billingContactName: string | null;
    billingPhone: string | null;
    billingAddress: string | null;
    billingCity: string | null;
    billingState: string | null;
    billingPincode: string | null;
    billingGstNumber: string | null;
    shippingSameAsBilling: boolean;
    shippingCompanyName: string | null;
    shippingContactName: string | null;
    shippingPhone: string | null;
    shippingAddress: string | null;
    shippingCity: string | null;
    shippingState: string | null;
    shippingPincode: string | null;
    shippingGstNumber: string | null;
    vendor: {
      name: string;
      vendorCode: string | null;
      city: string | null;
      state: string | null;
      pincode: string | null;
      contactPhone: string | null;
      primaryEmail: string | null;
      gstNumber: string | null;
      address?: string | null;
      contactName?: string | null;
    };
    branch: {
      id: string;
      name: string;
      code: string;
      address: string | null;
      city: string | null;
      state: string | null;
      pincode: string | null;
      gstin: string | null;
    } | null;
    sourceQuotation: { id: string; quoteNo: string } | null;
    lineItems: PurchaseOrderPdfLineItem[];
  };
  organization: {
    name: string;
    logoUrl: string | null;
    gstState: string | null;
    settings: Record<string, unknown>;
  };
  /** PDF “From,” sign-off (name, designation, contact). */
  fromSignOff: {
    fromName: string | null;
    fromTitle: string | null;
    fromPhone: string | null;
    fromEmail: string | null;
  };
}
