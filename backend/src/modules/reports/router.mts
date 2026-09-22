// src/modules/reports/reports.router.mts
import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import reportsController from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  TechReportQueryDto,
  OverviewQueryDto,
  CustomerReportQueryDto,
  PerformanceCockpitQueryDto,
} from "./dto.mts";
import {
  AttendanceIdParamDto,
  AttendanceListQueryDto,
  AttendanceTeamOptionsQueryDto,
  UpdateAttendanceDto,
} from "./attendance.dto.mts";
import { spreadsheetUploadMiddleware } from "@/middlewares/upload.mts";

const router = Router();
router.use(authMiddleware);

const adminOnly = requireRole("SUPER_ADMIN");

router.get(
  "/attendance/team-options",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(AttendanceTeamOptionsQueryDto, "query"),
  asyncHandler(reportsController.getAttendanceTeamOptions),
);

router.get(
  "/attendance",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(AttendanceListQueryDto, "query"),
  asyncHandler(reportsController.getAttendance),
);

router.get(
  "/attendance/export/excel",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(AttendanceListQueryDto, "query"),
  asyncHandler(reportsController.exportAttendanceExcel),
);

router.get(
  "/attendance/export/csv",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(AttendanceListQueryDto, "query"),
  asyncHandler(reportsController.exportAttendanceCsv),
);

router.get(
  "/attendance/template",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "edit"),
  asyncHandler(reportsController.downloadAttendanceTemplate),
);

router.post(
  "/attendance/upload",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "edit"),
  spreadsheetUploadMiddleware(),
  asyncHandler(reportsController.uploadAttendanceSheet),
);

router.patch(
  "/attendance/:id",
  adminOnly,
  requireModulePermission(AppModule.ATTENDANCE, "edit"),
  validate(AttendanceIdParamDto, "params"),
  validate(UpdateAttendanceDto),
  asyncHandler(reportsController.updateAttendance),
);

router.get(
  "/performance-cockpit",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(PerformanceCockpitQueryDto, "query"),
  asyncHandler(reportsController.getPerformanceCockpit),
);

router.get(
  "/export/overview/excel",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewExcel),
);

router.get(
  "/export/overview/csv",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.exportOverviewCsv),
);

router.get(
  "/export/leaderboard/excel",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardExcel),
);

router.get(
  "/export/leaderboard/csv",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportLeaderboardCsv),
);

router.get(
  "/export/site-overview/excel",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewExcel),
);

router.get(
  "/export/site-overview/csv",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportSiteOverviewCsv),
);

router.get(
  "/export/technician-detail/excel",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailExcel),
);

router.get(
  "/export/technician-detail/csv",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.exportTechnicianDetailCsv),
);

router.get(
  "/overview",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getOverview),
);

router.get(
  "/technicians",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(TechReportQueryDto, "query"),
  asyncHandler(reportsController.getTechReport),
);

router.get(
  "/customers",
  adminOnly,
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(CustomerReportQueryDto, "query"),
  asyncHandler(reportsController.getCustomerReport),
);

/** Technicians may only fetch their own report summary. */
router.get(
  "/my-report",
  requireRole("TECHNICIAN", "SUPER_ADMIN"),
  requireModulePermission(AppModule.PERFORMANCE, "view"),
  validate(OverviewQueryDto, "query"),
  asyncHandler(reportsController.getMyReport),
);

export default router;
