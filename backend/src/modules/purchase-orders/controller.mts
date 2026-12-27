// src/modules/purchase-orders/controller.mts

import { Request, Response } from "express";
import purchaseOrderService from "./service.mts";
import vendorService from "./vendor.service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateFromQuotationDtoType,
  CreatePurchaseOrderDtoType,
  CreateVendorDtoType,
  IdParamDtoType,
  PurchaseOrderListQueryDtoType,
  PurchaseOrderTransitionDtoType,
  UpdatePurchaseOrderDtoType,
  UpdateVendorDtoType,
  VendorIdParamDtoType,
  VendorListQueryDtoType,
  ReceivePurchaseOrderDtoType,
  UpdatePurchaseOrderTermsSettingsDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

function sendDownload(
  res: Response,
  buffer: Buffer,
  filename: string,
  contentType: string,
) {
  res.setHeader("Content-Type", contentType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename.replace(/"/g, "")}"`,
  );
  res.setHeader("Content-Length", buffer.length);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).end(buffer);
}

class PurchaseOrderController {
  getTermsSettings = async (_req: Request, res: Response): Promise<void> => {
    const settings = await purchaseOrderService.getTermsSettings();
    HttpResponse.ok(res, settings, "Purchase order terms settings fetched");
  };

  updateTermsSettings = async (req: Request, res: Response): Promise<void> => {
    const settings = await purchaseOrderService.updateTermsSettings(
      req.body as UpdatePurchaseOrderTermsSettingsDtoType,
    );
    HttpResponse.ok(res, settings, "Purchase order terms settings updated");
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const result = await purchaseOrderService.list(
      getParsedQuery<PurchaseOrderListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, result, "Purchase orders fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, po, "Purchase order fetched");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.create(
      req.body as CreatePurchaseOrderDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, po, "Purchase order created");
  };

  duplicate = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.duplicate(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, po, "Purchase order duplicated as a draft");
  };

  createFromQuotation = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.createFromQuotation(
      req.body as CreateFromQuotationDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, po, "Purchase order created from quotation");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.update(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as UpdatePurchaseOrderDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, po, "Purchase order updated");
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.softDelete(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, po, "Purchase order deleted");
  };

  receive = async (req: Request, res: Response): Promise<void> => {
    const data = await purchaseOrderService.receive(
      getParsedParams<IdParamDtoType>(req).id,
      (req.body ?? {}) as ReceivePurchaseOrderDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Purchase order received into inventory");
  };

  submit = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.submit(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.body as PurchaseOrderTransitionDtoType,
    );
    HttpResponse.ok(res, po, "Purchase order submitted");
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.approve(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.body as PurchaseOrderTransitionDtoType,
    );
    HttpResponse.ok(res, po, "Purchase order approved");
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    const po = await purchaseOrderService.reject(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.body as PurchaseOrderTransitionDtoType,
    );
    HttpResponse.ok(res, po, "Purchase order rejected");
  };

  exportPdf = async (req: Request, res: Response): Promise<void> => {
    const { buffer, filename } = await purchaseOrderService.exportPdf(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    sendDownload(res, buffer, filename, "application/pdf");
  };

  // ── Vendors ───────────────────────────────────────────────────────────────

  listVendors = async (req: Request, res: Response): Promise<void> => {
    const data = await vendorService.list(
      getParsedQuery<VendorListQueryDtoType>(req),
    );
    HttpResponse.ok(res, data, "Vendors fetched");
  };

  getVendorById = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<VendorIdParamDtoType>(req);
    const data = await vendorService.getById(id);
    HttpResponse.ok(res, data, "Vendor fetched");
  };

  createVendor = async (req: Request, res: Response): Promise<void> => {
    const data = await vendorService.create(
      req.body as CreateVendorDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Vendor created");
  };

  downloadVendorTemplate = async (
    _req: Request,
    res: Response,
  ): Promise<void> => {
    const buffer = await vendorService.buildBulkTemplate();
    sendDownload(
      res,
      buffer,
      "vendor-bulk-template.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  };

  uploadVendorsSheet = async (req: Request, res: Response): Promise<void> => {
    const file = (
      req as AuthRequest & {
        uploadedSpreadsheet?: { buffer: Buffer; fileName: string };
      }
    ).uploadedSpreadsheet;
    if (!file) {
      HttpResponse.badRequest(res, "No file uploaded");
      return;
    }
    const result = await vendorService.bulkCreateFromSheet(
      file.buffer,
      file.fileName,
      (req as AuthRequest).user,
    );
    if (result.totalCreated === 0) {
      res.status(200).json({
        success: false,
        message: "No vendors could be created",
        data: result,
      });
      return;
    }
    if (result.totalFailed > 0) {
      res.status(207).json({
        success: true,
        message: `${result.totalCreated} vendor(s) created, ${result.totalFailed} failed`,
        data: result,
      });
      return;
    }
    HttpResponse.created(
      res,
      result,
      `${result.totalCreated} vendor(s) created successfully`,
    );
  };

  updateVendor = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<VendorIdParamDtoType>(req);
    const data = await vendorService.update(
      id,
      req.body as UpdateVendorDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Vendor updated");
  };

  deleteVendor = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<VendorIdParamDtoType>(req);
    const data = await vendorService.softDelete(
      id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Vendor deleted");
  };
}

export default new PurchaseOrderController();
