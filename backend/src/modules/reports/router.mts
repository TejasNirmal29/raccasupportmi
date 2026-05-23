// src/modules/reports/reports.router.mts
import { Router } from "express";
import reportsController from "./controller.mts";
import authMiddleware from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  TechReportQueryDto,
  OverviewQueryDto,
  CustomerReportQueryDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

// ── Export routes for Overview Dashboard ───────────────────────
/**
 * GET /api/v1/reports/export/overview/excel
 * GET /api/v1/reports/export/overview/csv
 * GET /api/v1/reports/export/overview/pdf
 */
router.get(
  "/export/overview/excel",
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewExcel),
);

router.get(
  "/export/overview/csv",
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewCsv),
);

router.get(
  "/export/overview/pdf",
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewPdf),
);

// ── Export routes for Leaderboard ────────────────────────────────
/**
 * GET /api/v1/reports/export/leaderboard/excel
 * GET /api/v1/reports/export/leaderboard/csv
 * GET /api/v1/reports/export/leaderboard/pdf
 */
router.get(
  "/export/leaderboard/excel",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardExcel),
);

router.get(
  "/export/leaderboard/csv",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardCsv),
);

router.get(
  "/export/leaderboard/pdf",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardPdf),
);

// ── Export routes for Site Overview ──────────────────────────────
/**
 * GET /api/v1/reports/export/site-overview/excel
 * GET /api/v1/reports/export/site-overview/csv
 * GET /api/v1/reports/export/site-overview/pdf
 */
router.get(
  "/export/site-overview/excel",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewExcel),
);

router.get(
  "/export/site-overview/csv",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewCsv),
);

router.get(
  "/export/site-overview/pdf",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewPdf),
);

// ── Export routes for Technician Detail ──────────────────────────
/**
 * GET /api/v1/reports/export/technician-detail/excel
 * GET /api/v1/reports/export/technician-detail/csv
 * GET /api/v1/reports/export/technician-detail/pdf
 */
router.get(
  "/export/technician-detail/excel",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailExcel),
);

router.get(
  "/export/technician-detail/csv",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailCsv),
);

router.get(
  "/export/technician-detail/pdf",
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailPdf),
);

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
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getMyReport),
);

export default router;
