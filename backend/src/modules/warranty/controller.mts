import { Request, Response } from "express";
import warrantyService from "./service.mts";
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
    );
    HttpResponse.ok(res, data, "Warranty fetched");
  };

  lookup = async (req: Request, res: Response): Promise<void> => {
    const { serialNumber, customerId } =
      req.parsedQuery as WarrantyLookupQueryDtoType;
    const data = await warrantyService.lookup(serialNumber, customerId);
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
}

export default new WarrantyController();
