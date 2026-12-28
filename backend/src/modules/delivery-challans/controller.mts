import { Request, Response } from "express";
import mime from "mime-types";
import fs from "fs";
import path from "path";
import deliveryChallanService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import { attachmentContentDisposition } from "@/lib/export-filename.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type { PodUploadFile } from "./pod-upload.mts";
import type {
  CreateDeliveryChallanDtoType,
  DeliveryChallanListQueryDtoType,
  IdParamDtoType,
  NextDcNoQueryDtoType,
  UpdateDeliveryChallanDtoType,
  UpdateDeliveryChallanSettingsDtoType,
  DispatchDeliveryChallanDtoType,
  PodDocumentParamDtoType,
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
    attachmentContentDisposition(filename),
  );
  res.setHeader("Content-Length", buffer.length);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).end(buffer);
}

class DeliveryChallanController {
  list = async (req: Request, res: Response): Promise<void> => {
    const result = await deliveryChallanService.list(
      getParsedQuery<DeliveryChallanListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, result, "Delivery challans fetched");
  };

  nextDcNo = async (req: Request, res: Response): Promise<void> => {
    const result = await deliveryChallanService.peekNextDcNo(
      getParsedQuery<NextDcNoQueryDtoType>(req).branchId,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, result, "Next delivery challan number");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Delivery challan fetched");
  };

  receivePod = async (req: Request, res: Response): Promise<void> => {
    const typedReq = req as Request & {
      podUploads?: PodUploadFile[];
      podUpload?: PodUploadFile;
    };
    const podUploads =
      typedReq.podUploads && typedReq.podUploads.length > 0
        ? typedReq.podUploads
        : typedReq.podUpload
          ? [typedReq.podUpload]
          : [];
    if (podUploads.length === 0) throw new AppError("Select the signed POD file", 400);
    const row = await deliveryChallanService.receivePod(
      getParsedParams<IdParamDtoType>(req).id,
      podUploads,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Signed POD uploaded and delivery closed");
  };

  downloadPod = async (req: Request, res: Response): Promise<void> => {
    const { absolutePath, fileName } = await deliveryChallanService.getPodFile(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    this.sendPodFile(res, absolutePath, fileName);
  };

  downloadPodDocument = async (req: Request, res: Response): Promise<void> => {
    const { id, docId } = getParsedParams<PodDocumentParamDtoType>(req);
    const { absolutePath, fileName } = await deliveryChallanService.getPodDocumentFile(
      id,
      docId,
      (req as AuthRequest).user,
    );
    this.sendPodFile(res, absolutePath, fileName);
  };

  removePodDocument = async (req: Request, res: Response): Promise<void> => {
    const { id, docId } = getParsedParams<PodDocumentParamDtoType>(req);
    const row = await deliveryChallanService.removePodDocument(
      id,
      docId,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "POD document removed");
  };

  removeLegacyPodFile = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const row = await deliveryChallanService.removeLegacyPodFile(
      id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "POD file removed");
  };

  private sendPodFile(res: Response, absolutePath: string, fileName: string): void {
    if (!fs.existsSync(absolutePath)) throw new AppError("Signed POD file not found", 404);
    const contentType = mime.lookup(absolutePath) || "application/octet-stream";
    const safeName = fileName.replace(/[\r\n"\\]/g, "_");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.sendFile(path.resolve(absolutePath));
  }

  create = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.create(
      req.body as CreateDeliveryChallanDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, row, "Delivery challan created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.update(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as UpdateDeliveryChallanDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Delivery challan updated");
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.softDelete(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Delivery challan deleted");
  };

  dispatch = async (req: Request, res: Response): Promise<void> => {
    const podUploads = (req as Request & { podUploads?: PodUploadFile[] }).podUploads ?? [];
    const row = await deliveryChallanService.dispatch(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.body as DispatchDeliveryChallanDtoType,
      podUploads,
    );
    HttpResponse.ok(res, row, "Delivery challan dispatched");
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.cancel(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Delivery challan cancelled");
  };

  uploadSignatory = async (req: Request, res: Response): Promise<void> => {
    const storedPath = (req as Request & { signatoryPath?: string })
      .signatoryPath;
    if (!storedPath) throw new AppError("No file uploaded", 400);
    const row = await deliveryChallanService.setSignatoryImage(
      getParsedParams<IdParamDtoType>(req).id,
      storedPath,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Signatory image saved");
  };

  removeSignatory = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.clearSignatoryImage(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Signatory image removed");
  };

  getSignatory = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    const abs = deliveryChallanService.resolveSignatoryFile(
      row.signatoryImagePath,
    );
    if (!abs || !fs.existsSync(abs)) {
      throw new AppError("Signatory image not found", 404);
    }
    const contentType = mime.lookup(abs) || "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", "inline");
    res.sendFile(path.resolve(abs));
  };

  exportPdf = async (req: Request, res: Response): Promise<void> => {
    const { buffer, filename } = await deliveryChallanService.exportPdf(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    sendDownload(res, buffer, filename, "application/pdf");
  };

  getSettings = async (_req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.getOrCreateSettings();
    HttpResponse.ok(res, row, "Delivery challan settings fetched");
  };

  updateSettings = async (req: Request, res: Response): Promise<void> => {
    const row = await deliveryChallanService.updateSettings(
      req.body as UpdateDeliveryChallanSettingsDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Delivery challan settings saved");
  };

  uploadSettingsLetterhead = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const storedPath = (req as Request & { settingsImagePath?: string })
      .settingsImagePath;
    if (!storedPath) throw new AppError("No file uploaded", 400);
    const row = await deliveryChallanService.setSettingsImage(
      "letterheadPath",
      storedPath,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Letterhead saved");
  };

  removeSettingsLetterhead = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const row = await deliveryChallanService.clearSettingsImage(
      "letterheadPath",
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Letterhead removed");
  };

  uploadSettingsSignatory = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const storedPath = (req as Request & { settingsImagePath?: string })
      .settingsImagePath;
    if (!storedPath) throw new AppError("No file uploaded", 400);
    const row = await deliveryChallanService.setSettingsImage(
      "defaultSignatoryImagePath",
      storedPath,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Default signatory photo saved");
  };

  removeSettingsSignatory = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const row = await deliveryChallanService.clearSettingsImage(
      "defaultSignatoryImagePath",
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, row, "Default signatory photo removed");
  };

  getSettingsImage = async (req: Request, res: Response): Promise<void> => {
    const slot = String(req.params.slot ?? "");
    if (slot !== "letterhead" && slot !== "signatory") {
      throw new AppError("Image not found", 404);
    }
    const settings = await deliveryChallanService.getOrCreateSettings();
    const stored =
      slot === "letterhead"
        ? settings.letterheadPath
        : slot === "signatory"
          ? settings.defaultSignatoryImagePath
          : null;
    const abs = deliveryChallanService.resolveSignatoryFile(stored);
    if (!abs || !fs.existsSync(abs)) {
      throw new AppError("Image not found", 404);
    }
    const contentType = mime.lookup(abs) || "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", "inline");
    res.sendFile(path.resolve(abs));
  };
}

export default new DeliveryChallanController();
