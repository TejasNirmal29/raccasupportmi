// src/modules/org-roles/controller.mts

import { Request, Response } from "express";
import orgRoleService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  ActorOverridesDtoType,
  ActorPermQueryDtoType,
  AssignActorRoleDtoType,
  CreateOrgRoleDtoType,
  IdParamDtoType,
  OrgRoleListQueryDtoType,
  UpdateOrgRoleDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class OrgRoleController {
  getMeta = async (_req: Request, res: Response): Promise<void> => {
    const data = orgRoleService.getMeta();
    HttpResponse.ok(res, data, "Roles metadata fetched");
  };

  getAll = async (req: Request, res: Response): Promise<void> => {
    const data = await orgRoleService.list(
      getParsedQuery<OrgRoleListQueryDtoType>(req),
    );
    HttpResponse.ok(res, data, "Org roles fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await orgRoleService.getById(id);
    HttpResponse.ok(res, data, "Org role fetched");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await orgRoleService.create(
      req.body as CreateOrgRoleDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Org role created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await orgRoleService.update(
      id,
      req.body as UpdateOrgRoleDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Org role updated");
  };

  resetToChart = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await orgRoleService.resetToChart(
      id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Role reset to chart defaults");
  };

  deactivate = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await orgRoleService.deactivate(id, (req as AuthRequest).user);
    HttpResponse.ok(res, data, "Org role deactivated");
  };

  getActorEffective = async (req: Request, res: Response): Promise<void> => {
    const data = await orgRoleService.getActorEffective(
      getParsedQuery<ActorPermQueryDtoType>(req),
    );
    HttpResponse.ok(res, data, "Actor effective permissions fetched");
  };

  assignRole = async (req: Request, res: Response): Promise<void> => {
    const data = await orgRoleService.assignRole(
      req.body as AssignActorRoleDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Org role assigned");
  };

  setOverrides = async (req: Request, res: Response): Promise<void> => {
    const data = await orgRoleService.setOverrides(
      req.body as ActorOverridesDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Actor permission overrides updated");
  };

  assignToEveryone = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await orgRoleService.assignToEveryone(
      id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Role given to everyone who can use it");
  };

  listAssignees = async (req: Request, res: Response): Promise<void> => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await orgRoleService.listAssignees(id);
    HttpResponse.ok(res, data, "Role assignees fetched");
  };
}

export default new OrgRoleController();
