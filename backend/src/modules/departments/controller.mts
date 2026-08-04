// src/modules/departments/controller.mts

import { Request, Response } from "express";
import departmentService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateDepartmentDtoType,
  DepartmentListQueryDtoType,
  IdParamDtoType,
  UpdateDepartmentDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class DepartmentController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const data = await departmentService.list(
      getParsedQuery<DepartmentListQueryDtoType>(req),
    );
    HttpResponse.ok(res, data, "Departments fetched");
  };

  getOptions = async (_req: Request, res: Response): Promise<void> => {
    const data = await departmentService.getOptions();
    HttpResponse.ok(res, data, "Department options fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await departmentService.getById(id);
    HttpResponse.ok(res, data, "Department fetched");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await departmentService.create(
      req.body as CreateDepartmentDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Department created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await departmentService.update(
      id,
      req.body as UpdateDepartmentDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Department updated");
  };

  deactivate = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await departmentService.deactivate(
      id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Department deactivated");
  };
}

export default new DepartmentController();
