// src/modules/reports/reports.router.mts
import { Router } from "express";
import reportsController from "./controller.mts";
import authMiddleware from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { TechReportQueryDto, OverviewQueryDto, CustomerReportQueryDto } from "./dto.mts";

const router = Router();
router.use(authMiddleware);

/**
 * GET /api/v1/reports/overview
 * KPIs, daily trend, category breakdown, city stats, top technicians/customers
 * Params: ?preset=this_month | ?from=ISO&to=ISO
 */
router.get(
  "/overview",
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getOverview),
);

/**
 * GET /api/v1/reports/technicians
 * List mode: technician summary + site overview + leaderboard
 * Detail mode (add ?technicianId=): full timesheet, ticket breakdown, category stats
 * Params: preset | from/to | city | search | page | limit | technicianId
 */
router.get(
  "/technicians",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.getTechReport),
);

/**
 * GET /api/v1/reports/customers
 * List mode: paginated customer list with ticket stats
 * Detail mode (add ?customerId=): tickets, category breakdown, technician breakdown
 * Params: preset | from/to | city | categoryId | search | page | limit | customerId
 */
router.get(
  "/customers",
  validate(CustomerReportQueryDto, "query"),
  asyncHandler(reportsController.getCustomerReport),
);

// Add after existing routes
router.get(
  "/my-report",
  authMiddleware, // technician token
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getMyReport),
);

export default router;
