// src/modules/customer-pos/controller.mts

import { Request, Response } from "express";
import customerPoService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateCustomerPoDtoType,
  CustomerPoListQueryDtoType,
  IdParamDtoType,
  UpdateCustomerPoDtoType,
} from "./dto.mts";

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

  getById = async (req: Request, res: Response): Promise<void> => {
    const data = await customerPoService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Customer PO fetched");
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
      {
        ...body,
        filePath: uploaded.customerPoFilePath ?? body.filePath ?? null,
        fileName: uploaded.customerPoFileName ?? body.fileName ?? null,
      },
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Customer PO created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const data = await customerPoService.update(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as UpdateCustomerPoDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Customer PO updated");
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
