// src/modules/ticket/routes.mts
import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import ticketController from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateTicketDto,
  UpdateTicketDto,
  AssignTechnicianDto,
  RemoveTechnicianDto,
  UpdateStatusDto,
  CloseTicketDto,
  TicketListQueryDto,
  IdParamDto,
  TicketAssigneeOptionsQueryDto,
  PublicCreateTicketDto,
} from "./dto.mts";
import { PublicSlugParamDto } from "@/modules/customer/dto.mts";
import { formRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import {
  ticketProofUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";

const router = Router();

router.post(
  "/public/:slug/tickets",
  formRateLimiter,
  validate(PublicSlugParamDto, "params"),
  validate(PublicCreateTicketDto),
  asyncHandler(ticketController.createPublicTicket),
);
router.use(authMiddleware);

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.getAllTickets),
);

router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.exportTicketsExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.exportTicketsCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.exportTicketsPdf),
);

router.get(
  "/assignee-options",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(TicketAssigneeOptionsQueryDto, "query"),
  asyncHandler(ticketController.getAssigneeOptions),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(ticketController.getTicketById),
);

router.get(
  "/:id/history",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(ticketController.getStatusHistory),
);

router.patch(
  "/:id/status",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "edit"),
  uploadRateLimiter,
  ticketProofUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(UpdateStatusDto),
  asyncHandler(ticketController.updateStatus),
);

router.patch(
  "/:id/close",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "edit"),
  uploadRateLimiter,
  ticketProofUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(CloseTicketDto),
  asyncHandler(ticketController.closeTicket),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "create"),
  validate(CreateTicketDto),
  asyncHandler(ticketController.createTicket),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TICKETS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateTicketDto),
  asyncHandler(ticketController.updateTicket),
);

router.patch(
  "/:id/assign",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TICKETS, "edit"),
  validate(IdParamDto, "params"),
  validate(AssignTechnicianDto),
  asyncHandler(ticketController.assignTechnician),
);

router.patch(
  "/:id/remove-technician",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TICKETS, "edit"),
  validate(IdParamDto, "params"),
  validate(RemoveTechnicianDto),
  asyncHandler(ticketController.removeTechnician),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(ticketController.deleteTicket),
);

export default router;
