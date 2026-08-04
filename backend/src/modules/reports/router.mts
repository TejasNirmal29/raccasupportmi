// src/modules/reports/reports.router.mts
import { Router } from "express";
import reportsController from "./controller.mts";
import authMiddleware, { requireRole } from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  TechReportQueryDto,
  OverviewQueryDto,
  CustomerReportQueryDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

const adminOnly = requireRole("SUPER_ADMIN");

// ── Export routes for Overview Dashboard ───────────────────────
router.get(
  "/export/overview/excel",
  adminOnly,
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewExcel),
);

router.get(
  "/export/overview/csv",
  adminOnly,
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewCsv),
);

router.get(
  "/export/leaderboard/excel",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardExcel),
);

router.get(
  "/export/leaderboard/csv",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardCsv),
);

router.get(
  "/export/site-overview/excel",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewExcel),
);

router.get(
  "/export/site-overview/csv",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewCsv),
);

router.get(
  "/export/technician-detail/excel",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailExcel),
);

router.get(
  "/export/technician-detail/csv",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailCsv),
);

router.get(
  "/overview",
  adminOnly,
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getOverview),
);

router.get(
  "/technicians",
  adminOnly,
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.getTechReport),
);

router.get(
  "/customers",
  adminOnly,
  validate(CustomerReportQueryDto, "query"),
  asyncHandler(reportsController.getCustomerReport),
);

/** Technicians may only fetch their own report summary. */
router.get(
  "/my-report",
  requireRole("TECHNICIAN", "SUPER_ADMIN"),
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getMyReport),
);

export default router;
