import type { Response } from "express";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type { UploadedSpreadsheet } from "@/middlewares/upload.mts";
import bulkCustomerService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { BulkCreateResult } from "./dto.mts";

function sendBulkResult(res: Response, result: BulkCreateResult, label: string) {
  if (result.totalCreated === 0) {
    HttpResponse.badRequest(res, `No ${label} could be created`, result);
    return;
  }
  if (result.totalFailed > 0) {
    res.status(207).json({
      success: true,
      message: `${result.totalCreated} ${label} created, ${result.totalFailed} failed`,
      data: result,
    });
    return;
  }
  HttpResponse.created(
    res,
    result,
    `${result.totalCreated} ${label} created successfully`,
  );
}

class BulkCustomerController {
  bulkCreate = async (req: AuthRequest, res: Response): Promise<void> => {
    const { customers } = ((req as AuthRequest & { parsedBody?: { customers: unknown[] } })
      .parsedBody ?? req.body) as { customers: unknown[] };

    const result = await bulkCustomerService.bulkCreate(
      customers,
      req.user,
      req.ip,
    );
    sendBulkResult(res, result, "customer(s)");
  };

  downloadTemplate = async (_req: AuthRequest, res: Response): Promise<void> => {
    const buffer = await bulkCustomerService.buildTemplate();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="customer-bulk-template.xlsx"',
    );
    res.setHeader("Content-Length", buffer.length);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).end(buffer);
  };

  uploadSheet = async (req: AuthRequest, res: Response): Promise<void> => {
    const file = (
      req as AuthRequest & { uploadedSpreadsheet?: UploadedSpreadsheet }
    ).uploadedSpreadsheet;
    if (!file) {
      HttpResponse.badRequest(res, "No file uploaded");
      return;
    }
    const result = await bulkCustomerService.bulkCreateFromSheet(
      file.buffer,
      file.fileName,
      req.user,
      req.ip,
    );
    // Always 200/207 so the client receives per-row errors (axios rejects 400 bodies).
    if (result.totalCreated === 0) {
      res.status(200).json({
        success: false,
        message: "No customers could be created",
        data: result,
      });
      return;
    }
    if (result.totalFailed > 0) {
      res.status(207).json({
        success: true,
        message: `${result.totalCreated} customer(s) created, ${result.totalFailed} failed`,
        data: result,
      });
      return;
    }
    HttpResponse.created(
      res,
      result,
      `${result.totalCreated} customer(s) created successfully`,
    );
  };
}

export default new BulkCustomerController();
