// src/modules/ticket/controller.mts
import { Request, Response } from "express";
import ticketService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateTicketDtoType,
  UpdateTicketDtoType,
  AssignTechnicianDtoType,
  RemoveTechnicianDtoType,
  UpdateStatusDtoType,
  CloseTicketDtoType,
  TicketListQueryDtoType,
  IdParamDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ??
    req.parsedParams) as unknown as T;
}
function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as unknown as T;
}
function getParsedBody<T>(req: Request): T {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (((req as any).parsedBody as T | undefined) ?? req.body) as T;
}

class TicketController {
  // POST /tickets — SUPER_ADMIN only
  createTicket = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.createTicket(
      getParsedBody<CreateTicketDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, ticket, "Ticket created successfully");
  };

  // GET /tickets
  // SUPER_ADMIN → all tickets
  // TECHNICIAN  → auto-scoped to assigned tickets in service layer
  getAllTickets = async (req: Request, res: Response): Promise<void> => {
    const result = await ticketService.getAllTickets(
      getParsedQuery<TicketListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, result, "Tickets fetched successfully");
  };

  // GET /tickets/:id
  getTicketById = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.getTicketById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, ticket, "Ticket fetched successfully");
  };

  // GET /tickets/:id/history
  getStatusHistory = async (req: Request, res: Response): Promise<void> => {
    const history = await ticketService.getStatusHistory(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, history, "Status history fetched successfully");
  };

  // PATCH /tickets/:id — SUPER_ADMIN only (edit fields)
  updateTicket = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.updateTicket(
      getParsedParams<IdParamDtoType>(req).id,
      getParsedBody<UpdateTicketDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, ticket, "Ticket updated successfully");
  };

  // PATCH /tickets/:id/assign — SUPER_ADMIN only
  assignTechnician = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.assignTechnician(
      getParsedParams<IdParamDtoType>(req).id,
      getParsedBody<AssignTechnicianDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, ticket, "Technician assigned successfully");
  };

  // PATCH /tickets/:id/remove-technician — SUPER_ADMIN only
  removeTechnician = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.removeTechnician(
      getParsedParams<IdParamDtoType>(req).id,
      getParsedBody<RemoveTechnicianDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, ticket, "Technician removed successfully");
  };

  // PATCH /tickets/:id/status — SUPER_ADMIN + TECHNICIAN (assigned only)
  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.updateStatus(
      getParsedParams<IdParamDtoType>(req).id,
      getParsedBody<UpdateStatusDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, ticket, "Ticket status updated successfully");
  };

  // PATCH /tickets/:id/close — SUPER_ADMIN + TECHNICIAN (assigned only)
  closeTicket = async (req: Request, res: Response): Promise<void> => {
    const ticket = await ticketService.closeTicket(
      getParsedParams<IdParamDtoType>(req).id,
      getParsedBody<CloseTicketDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, ticket, "Ticket closed successfully");
  };

  // DELETE /tickets/:id — SUPER_ADMIN (isSystemAdmin enforced via middleware)
  deleteTicket = async (req: Request, res: Response): Promise<void> => {
    await ticketService.deleteTicket(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Ticket deleted successfully");
  };
}

export default new TicketController();
