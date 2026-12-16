import type {
  DeliveryChallanRemark,
  DeliveryChallanSignatoryMode,
  DeliveryChallanStatus,
} from "@prisma/client.ts";

export interface IDeliveryChallanLineSerial {
  id: string;
  inventorySerialId: string | null;
  serialNumber: string;
}

export interface IDeliveryChallanLineItem {
  id: string;
  sortOrder: number;
  description: string;
  sku: string | null;
  uom: string | null;
  hsnSac: string | null;
  quantity: number;
  unitPrice: number | null;
  remark: DeliveryChallanRemark;
  remarkOther: string | null;
  productId: string | null;
  customerPoLineId?: string | null;
  product: { id: string; name: string; sku: string | null } | null;
  serials: IDeliveryChallanLineSerial[];
}

export interface IDeliveryChallanPodDocument {
  id: string;
  name: string;
  createdAt: Date;
}

export interface IDeliveryChallan {
  id: string;
  dcNo: string;
  branchId: string;
  customerId: string;
  status: DeliveryChallanStatus;
  challanDate: Date;
  customerPoId?: string | null;
  customerPoNumber: string | null;
  customerPoDate: Date | null;
  transportMode: string | null;
  shippingCompanyName: string | null;
  shippingContactName: string | null;
  shippingPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPincode: string | null;
  shippingGstNumber: string | null;
  addWarranty: boolean;
  totalAmount: number | null;
  notes: string | null;
  signatoryMode: DeliveryChallanSignatoryMode;
  signatoryName: string | null;
  signatoryImagePath: string | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdByUserId: string | null;
  createdByTechId: string | null;
  dispatchedAt: Date | null;
  dispatchDate: Date | null;
  courierCompany: string | null;
  courierOtherName: string | null;
  selfCompanyName: string | null;
  selfPersonName: string | null;
  docketNumber: string | null;
  trackingLink: string | null;
  podDueDate: Date | null;
  podStatus: "PENDING" | "RECEIVED" | null;
  podReceivedAt: Date | null;
  podFilePath: string | null;
  podFileName: string | null;
  podDocuments?: IDeliveryChallanPodDocument[];
  createdAt: Date;
  updatedAt: Date;
  customer?: {
    id: string;
    customerId: string;
    companyName: string;
    pocName: string;
    pocPhone: string | null;
    secondaryPocName?: string | null;
    secondaryPocPhone?: string | null;
    pocEmail?: string | null;
    city: string;
    address: string | null;
    gstNumber: string | null;
  };
  branch?: { id: string; name: string; code: string };
  lineItems?: IDeliveryChallanLineItem[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedDeliveryChallans {
  data: IDeliveryChallan[];
  meta: PaginationMeta;
}

export interface DeliveryChallanFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: DeliveryChallanStatus | "CLOSED";
  customerId?: string;
  branchId?: string | { in: string[] };
  podReminder?: boolean;
}
