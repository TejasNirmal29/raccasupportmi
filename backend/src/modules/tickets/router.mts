// src/modules/ticket/routes.mts
import { Router } from "express";
import ticketController from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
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
} from "./dto.mts";
import {
  ticketProofUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";

const router = Router();
router.use(authMiddleware);

// ─── SUPER_ADMIN + TECHNICIAN (read) ─────────────────────────────────────────

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.getAllTickets),
);

// ─── Export routes (SUPER_ADMIN + TECHNICIAN) ────────────────────────────────
// These must come AFTER the "/" route but BEFORE "/:id" to avoid ID matching

router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.exportTicketsExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.exportTicketsCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TicketListQueryDto, "query"),
  asyncHandler(ticketController.exportTicketsPdf),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(ticketController.getTicketById),
);

router.get(
  "/:id/history",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(ticketController.getStatusHistory),
);

// ─── SUPER_ADMIN + TECHNICIAN (write) ────────────────────────────────────────
// Service layer enforces that TECHNICIAN can only mutate their own assigned tickets

router.patch(
  "/:id/status",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  uploadRateLimiter,
  ticketProofUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(UpdateStatusDto),
  asyncHandler(ticketController.updateStatus),
);

router.patch(
  "/:id/close",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  uploadRateLimiter,
  ticketProofUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(CloseTicketDto),
  asyncHandler(ticketController.closeTicket),
);

// ─── SUPER_ADMIN only ─────────────────────────────────────────────────────────

// Allow both SUPER_ADMIN and TECHNICIAN to create tickets
router.post(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(CreateTicketDto),
  asyncHandler(ticketController.createTicket),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  validate(UpdateTicketDto),
  asyncHandler(ticketController.updateTicket),
);

router.patch(
  "/:id/assign",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  validate(AssignTechnicianDto),
  asyncHandler(ticketController.assignTechnician),
);

router.patch(
  "/:id/remove-technician",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  validate(RemoveTechnicianDto),
  asyncHandler(ticketController.removeTechnician),
);

// DELETE — SUPER_ADMIN + must be system admin (isSystemAdmin: true)
router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin, // extra guard: only isSystemAdmin=true can delete
  validate(IdParamDto, "params"),
  asyncHandler(ticketController.deleteTicket),
);

export default router;
