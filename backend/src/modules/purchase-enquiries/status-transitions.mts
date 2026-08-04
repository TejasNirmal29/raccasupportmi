// src/modules/purchase-enquiries/status-transitions.mts

import { PurchaseEnquiryStatus } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";

export function isEnquiryEditableStatus(
  status: PurchaseEnquiryStatus,
): boolean {
  return status === PurchaseEnquiryStatus.DRAFT;
}

export function assertEnquiryEditable(status: PurchaseEnquiryStatus): void {
  if (!isEnquiryEditableStatus(status)) {
    throw new AppError("Only draft enquiries can be edited", 400);
  }
}

export function assertEnquirySendTransition(
  status: PurchaseEnquiryStatus,
): PurchaseEnquiryStatus {
  if (status !== PurchaseEnquiryStatus.DRAFT) {
    throw new AppError("Only draft enquiries can be sent", 400);
  }
  return PurchaseEnquiryStatus.SENT;
}

export function assertEnquiryCloseTransition(
  status: PurchaseEnquiryStatus,
): PurchaseEnquiryStatus {
  if (
    status === PurchaseEnquiryStatus.CLOSED ||
    status === PurchaseEnquiryStatus.CANCELLED
  ) {
    throw new AppError(
      `Enquiry is already ${status.toLowerCase()}`,
      400,
    );
  }
  return PurchaseEnquiryStatus.CLOSED;
}

const CONVERTIBLE: readonly PurchaseEnquiryStatus[] = [
  PurchaseEnquiryStatus.DRAFT,
  PurchaseEnquiryStatus.SENT,
  PurchaseEnquiryStatus.QUOTED,
];

export function assertEnquiryConvertible(status: PurchaseEnquiryStatus): void {
  if (!CONVERTIBLE.includes(status)) {
    throw new AppError(
      `Cannot convert enquiry in ${status.toLowerCase()} status`,
      400,
    );
  }
}
