import { Request, Response } from "express";
import adminService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";import { AdminFilters } from "./interface.mts";
import { AdminListQueryDtoType } from "./dto.mts";

class AdminController {
  create = async (req: Request, res: Response) => {
    const data = await adminService.createAdmin(
      req.body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, data, "Admin created");
  };

  getAll = async (req: Request, res: Response) => {
    const filters=req.parsedQuery as AdminListQueryDtoType;
    const data = await adminService.getAllAdmins(filters);
    HttpResponse.ok(res, data, "Admins fetched");
  };

  getById = async (req: Request, res: Response) => {
    const data = await adminService.getAdminById(req.parsedParams.id as string);
    HttpResponse.ok(res, data, "Admin fetched");
  };

  update = async (req: Request, res: Response) => {
    const data = await adminService.updateAdmin(
      req.parsedParams.id as string,
      req.body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Admin updated");
  };

  toggle = async (req: Request, res: Response) => {
    const data = await adminService.toggleStatus(
      req.parsedParams.id as string,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Status updated");
  };

  delete = async (req: Request, res: Response) => {
    await adminService.deleteAdmin(
      req.parsedParams.id as string,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Admin deleted");
  };
}

export default new AdminController();
