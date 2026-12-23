// src/modules/customer-pos/controller.mts

import { Request, Response } from "express";
import customerPoService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateCustomerPoDtoType,
  CustomerPoListQueryDtoType,
  DcPrefillQueryDtoType,
  DcSelectableQueryDtoType,
  IdParamDtoType,
  ReviseCustomerPoDtoType,
  UpdateCustomerPoDtoType,
} from "./dto.mts";
import type { InventoryProductSearchQueryDtoType } from "@modules/inventory/dto.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { safeUnlinkCustomerPoFile } from "./upload.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class CustomerPoController {
  list = async (req: Request, res: Response): Promise<void> => {
    const data = await customerPoService.list(
      getParsedQuery<CustomerPoListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Customer POs fetched");
  };

  searchCatalogProducts = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const products = await customerPoService.searchCatalogProducts(
      getParsedQuery<InventoryProductSearchQueryDtoType>(req),
    );
    HttpResponse.ok(res, products, "Catalog products fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const data = await customerPoService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Customer PO fetched");
  };

  getDeliveryChallanPrefill = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = getParsedQuery<DcPrefillQueryDtoType>(req);
    const data = await customerPoService.getDeliveryChallanPrefill(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      query.excludeDcId,
    );
    HttpResponse.ok(res, data, "Delivery challan prefill fetched");
  };

  listDeliveryChallanSelectable = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = getParsedQuery<DcSelectableQueryDtoType>(req);
    const data = await customerPoService.listDeliveryChallanSelectable(
      (req as AuthRequest).user,
      query,
    );
    HttpResponse.ok(res, data, "Selectable Customer POs fetched");
  };

  getFile = async (req: Request, res: Response): Promise<void> => {
    const file = await customerPoService.getFile(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );

    res.setHeader("Content-Type", file.contentType);
    if (
      file.contentType.startsWith("image/") ||
      file.contentType === "application/pdf"
    ) {
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(file.downloadName)}"`,
      );
    } else {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(file.downloadName)}"`,
      );
    }
    res.sendFile(file.absolutePath);
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const uploaded = req as Request & {
      customerPoFilePath?: string;
      customerPoFileName?: string;
    };
    const body = req.body as CreateCustomerPoDtoType;
    const data = await customerPoService.create(
      body,
      (req as AuthRequest).user,
      uploaded.customerPoFilePath && uploaded.customerPoFileName
        ? {
            filePath: uploaded.customerPoFilePath,
            fileName: uploaded.customerPoFileName,
          }
        : undefined,
    );
    HttpResponse.created(res, data, "Customer PO created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const uploaded = req as Request & {
      customerPoFilePath?: string;
      customerPoFileName?: string;
    };
    const body = req.body as UpdateCustomerPoDtoType;
    const uploadedFile =
      uploaded.customerPoFilePath && uploaded.customerPoFileName
        ? {
            filePath: uploaded.customerPoFilePath,
            fileName: uploaded.customerPoFileName,
          }
        : undefined;

    if (uploadedFile && body.removeFile === true) {
      safeUnlinkCustomerPoFile(uploadedFile.filePath);
      throw new AppError(
        "Cannot upload a new file and remove the existing file at the same time",
        400,
      );
    }

    const data = await customerPoService.update(
      getParsedParams<IdParamDtoType>(req).id,
      body,
      (req as AuthRequest).user,
      uploadedFile,
    );
    HttpResponse.ok(res, data, "Customer PO updated");
  };

  revise = async (req: Request, res: Response): Promise<void> => {
    const data = await customerPoService.revise(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as ReviseCustomerPoDtoType,
      req.user!,
      req.ip,
    );
    res.status(201).json({ success: true, message: "Customer PO revised", data });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const data = await customerPoService.softDelete(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Customer PO deleted");
  };
}

export default new CustomerPoController();
