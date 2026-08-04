// src/modules/leave/controller.mts

import { Request, Response } from "express";
import leaveService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateLeaveRequestDtoType,
  IdParamDtoType,
  LeaveListQueryDtoType,
  ReviewLeaveDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class LeaveController {
  list = async (req: Request, res: Response): Promise<void> => {
    const data = await leaveService.list(
      getParsedQuery<LeaveListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Leave requests fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const data = await leaveService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Leave request fetched");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await leaveService.create(
      req.body as CreateLeaveRequestDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Leave request created");
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    const data = await leaveService.approve(
      getParsedParams<IdParamDtoType>(req).id,
      (req.body ?? {}) as ReviewLeaveDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Leave request approved");
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    const data = await leaveService.reject(
      getParsedParams<IdParamDtoType>(req).id,
      (req.body ?? {}) as ReviewLeaveDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Leave request rejected");
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    const data = await leaveService.cancel(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Leave request cancelled");
  };
}

export default new LeaveController();
