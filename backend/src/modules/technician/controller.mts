import { Request, Response } from "express";
import technicianService from "./service.mts";
import technicianExportService from "./export.service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import { AppError } from "@/middlewares/error.middleware.mjs";
import type {
  TechnicianListQueryDtoType,
  TechnicianOptionsQueryDtoType,
  UpdateTechnicianProfileDtoType,
} from "./dto.mts";

class TechnicianController {
  getOptions = async (req: Request, res: Response) => {
    const data = await technicianService.getOptions(
      (req.parsedQuery ?? {}) as TechnicianOptionsQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Technician options fetched");
  };

  getAll = async (req: Request, res: Response) => {
    const data = await technicianService.getAll(
      req.parsedQuery as TechnicianListQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Technicians fetched");
  };

  getById = async (req: Request, res: Response) => {
    const user = (req as AuthRequest).user;
    const id = req.parsedParams.id as string;

    // Technicians can only fetch their own profile
    if (user.role === "TECHNICIAN" && user.id !== id) {
      throw new AppError("Forbidden", 403);
    }

    const data = await technicianService.getById(id, user);
    HttpResponse.ok(res, data, "Technician fetched");
  };

  create = async (req: Request, res: Response) => {
    const data = await technicianService.create(
      req.body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, data, "Technician created");
  };

  update = async (req: Request, res: Response) => {
    const data = await technicianService.update(
      req.parsedParams.id as string,
      req.body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Technician updated");
  };

  updateProfile = async (req: Request, res: Response) => {
    const user = (req as AuthRequest).user;
    const data = await technicianService.updateProfile(
      user.id,
      req.body as UpdateTechnicianProfileDtoType,
      user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Profile updated successfully");
  };

  getProfile = async (req: Request, res: Response) => {
    const user = (req as AuthRequest).user;
    const data = await technicianService.getById(user.id);
    HttpResponse.ok(res, data, "Profile fetched");
  };

  delete = async (req: Request, res: Response) => {
    await technicianService.delete(
      req.parsedParams.id as string,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Technician deleted");
  };

  bulkCreate = async (req: Request, res: Response) => {
    const data = await technicianService.bulkCreate(
      req.body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, data, `${data.created} technician(s) created`);
  };

  bulkSendCredentials = async (req: Request, res: Response) => {
    const data = await technicianService.bulkSendCredentials(
      req.body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(
      res,
      data,
      `Credentials sent to ${data.sent} technician(s)${data.failed.length ? `, ${data.failed.length} failed` : ""}`,
    );
  };

  exportTechniciansExcel = async (req: Request, res: Response) => {
    const technicians = await technicianService.exportAllTechnicians(
      req.parsedQuery as TechnicianListQueryDtoType,
      (req as AuthRequest).user,
    );
    const buffer = await technicianExportService.exportToExcel(technicians);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Technicians_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportTechniciansCsv = async (req: Request, res: Response) => {
    const technicians = await technicianService.exportAllTechnicians(
      req.parsedQuery as TechnicianListQueryDtoType,
      (req as AuthRequest).user,
    );
    const csv = technicianExportService.exportToCsv(technicians);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="technicians_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportTechniciansPdf = async (req: Request, res: Response) => {
    const technicians = await technicianService.exportAllTechnicians(
      req.parsedQuery as TechnicianListQueryDtoType,
      (req as AuthRequest).user,
    );
    const buffer = await technicianExportService.exportToPdf(technicians);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Technicians_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };
}

export default new TechnicianController();
