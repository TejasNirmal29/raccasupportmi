// src/modules/branches/controller.mts

import { Request, Response } from "express";
import branchService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  BranchListQueryDtoType,
  CreateBranchDtoType,
  IdParamDtoType,
  TechnicianIdParamDtoType,
  UpdateBranchDtoType,
  UpdateTechnicianBranchesDtoType,
  UpdateUserBranchesDtoType,
  UserIdParamDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class BranchController {
  getPublicOptions = async (_req: Request, res: Response): Promise<void> => {
    const data = await branchService.getPublicOptions();
    HttpResponse.ok(res, data, "Public branch options fetched");
  };

  getMe = async (req: Request, res: Response): Promise<void> => {
    const data = await branchService.getMe((req as AuthRequest).user);
    HttpResponse.ok(res, data, "Branch access fetched");
  };

  getAll = async (req: Request, res: Response): Promise<void> => {
    const data = await branchService.list(
      getParsedQuery<BranchListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Branches fetched");
  };

  getOptions = async (req: Request, res: Response): Promise<void> => {
    const data = await branchService.getOptions((req as AuthRequest).user);
    HttpResponse.ok(res, data, "Branch options fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await branchService.getById(id, (req as AuthRequest).user);
    HttpResponse.ok(res, data, "Branch fetched");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await branchService.create(
      req.body as CreateBranchDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Branch created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await branchService.update(
      id,
      req.body as UpdateBranchDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Branch updated");
  };

  setDefault = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await branchService.setDefault(id, (req as AuthRequest).user);
    HttpResponse.ok(res, data, "Default branch updated");
  };

  deactivate = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await branchService.deactivate(id, (req as AuthRequest).user);
    HttpResponse.ok(res, data, "Branch deactivated");
  };

  getUserMemberships = async (req: Request, res: Response): Promise<void> => {
    const { userId } = getParsedParams<UserIdParamDtoType>(req);
    const data = await branchService.getUserMemberships(userId);
    HttpResponse.ok(res, data, "User branch memberships fetched");
  };

  updateUserMemberships = async (req: Request, res: Response): Promise<void> => {
    const { userId } = getParsedParams<UserIdParamDtoType>(req);
    const data = await branchService.updateUserMemberships(
      userId,
      req.body as UpdateUserBranchesDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "User branch memberships updated");
  };

  getTechnicianMemberships = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const { technicianId } = getParsedParams<TechnicianIdParamDtoType>(req);
    const data = await branchService.getTechnicianMemberships(technicianId);
    HttpResponse.ok(res, data, "Technician branch memberships fetched");
  };

  updateTechnicianMemberships = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const { technicianId } = getParsedParams<TechnicianIdParamDtoType>(req);
    const data = await branchService.updateTechnicianMemberships(
      technicianId,
      req.body as UpdateTechnicianBranchesDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Technician branch memberships updated");
  };
}

export default new BranchController();
