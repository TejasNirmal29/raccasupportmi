import { Request, Response } from "express";
import technicianService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import { TechnicianFilters } from "./interface.mts";

class TechnicianController {
  getOptions = async (req: Request, res: Response) => {
    const data = await technicianService.getOptions();
    HttpResponse.ok(res, data, "Technician options fetched");
  };
  getAll = async (req: Request, res: Response) => {
    const data = await technicianService.getAll(
      req.parsedQuery as TechnicianFilters,
    );
    HttpResponse.ok(res, data, "Technicians fetched");
  };

  getById = async (req: Request, res: Response) => {
    const data = await technicianService.getById(req.parsedParams.id as string);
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

  delete = async (req: Request, res: Response) => {
    await technicianService.delete(
      req.parsedParams.id as string,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Technician deleted");
  };
}

export default new TechnicianController();
