import { Request, Response } from "express";
import warrantyService from "./service.mts";
import warrantyExportService from "./export.service.mts";
import HttpResponse from "@/utils/response.mts";
import { ActorType } from "@prisma/client.ts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateWarrantyDtoType,
  UpdateWarrantyDtoType,
  WarrantyListQueryDtoType,
  WarrantyLookupQueryDtoType,
  IdParamDtoType,
} from "./dto.mts";

// Derive ActorType from JWT role
function actorType(req: Request): ActorType {
  return (req as AuthRequest).user.role === "TECHNICIAN"
    ? ActorType.TECHNICIAN
    : ActorType.USER;
}

class WarrantyController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const data = await warrantyService.getAll(
      req.parsedQuery as WarrantyListQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Warranties fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.parsedParams as IdParamDtoType;
    const ticketPage = Number(req.query.ticketPage) || 1;
    const ticketLimit = Number(req.query.ticketLimit) || 5;
    const data = await warrantyService.getWarrantyDetail(
      id,
      ticketPage,
      ticketLimit,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Warranty fetched");
  };

  lookup = async (req: Request, res: Response): Promise<void> => {
    const { serialNumber, customerId } =
      req.parsedQuery as WarrantyLookupQueryDtoType;
    const data = await warrantyService.lookup(
      serialNumber,
      customerId,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, data ? "Warranty found" : "No warranty found");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await warrantyService.create(
      req.body as CreateWarrantyDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.created(res, data, "Warranty created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const data = await warrantyService.update(
      (req.parsedParams as IdParamDtoType).id,
      req.body as UpdateWarrantyDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, data, "Warranty updated");
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    await warrantyService.delete(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, null, "Warranty deleted");
  };

  exportWarrantiesExcel = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const warranties = await warrantyService.exportAllWarranties(
      req.parsedQuery as WarrantyListQueryDtoType,
      (req as AuthRequest).user,
    );
    const buffer = await warrantyExportService.exportToExcel(warranties);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Warranties_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportWarrantiesCsv = async (req: Request, res: Response): Promise<void> => {
    const warranties = await warrantyService.exportAllWarranties(
      req.parsedQuery as WarrantyListQueryDtoType,
      (req as AuthRequest).user,
    );
    const csv = warrantyExportService.exportToCsv(warranties);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="warranties_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportWarrantiesPdf = async (req: Request, res: Response): Promise<void> => {
    const warranties = await warrantyService.exportAllWarranties(
      req.parsedQuery as WarrantyListQueryDtoType,
      (req as AuthRequest).user,
    );
    const buffer = await warrantyExportService.exportToPdf(warranties);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Warranties_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };
}

export default new WarrantyController();
