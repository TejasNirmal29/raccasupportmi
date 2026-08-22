// src/modules/purchase-enquiries/controller.mts

import { Request, Response } from "express";
import purchaseEnquiryService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  ConvertEnquiryDtoType,
  CreateFromQuotationDtoType,
  CreatePurchaseEnquiryDtoType,
  IdParamDtoType,
  PurchaseEnquiryListQueryDtoType,
  UpdatePurchaseEnquiryDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class PurchaseEnquiryController {
  list = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.list(
      getParsedQuery<PurchaseEnquiryListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiries fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiry fetched");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.create(
      req.body as CreatePurchaseEnquiryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Purchase enquiry created");
  };

  createFromQuotation = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.createFromQuotation(
      (req.body as CreateFromQuotationDtoType).quotationId,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Purchase enquiry draft created from quotation");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.update(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as UpdatePurchaseEnquiryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiry updated");
  };

  send = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.send(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiry sent");
  };

  close = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.close(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiry closed");
  };

  convert = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.convertToPurchaseOrder(
      getParsedParams<IdParamDtoType>(req).id,
      (req.body ?? {}) as ConvertEnquiryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiry converted to PO");
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseEnquiryService.softDelete(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase enquiry deleted");
  };
}

export default new PurchaseEnquiryController();
