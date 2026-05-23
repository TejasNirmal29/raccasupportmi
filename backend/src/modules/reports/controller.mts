// src/modules/reports/reports.controller.mts
import { Request, Response } from "express";
import reportsService from "./service.mts";
import * as reportsExportService from "./export.service.mts";
import HttpResponse from "@/utils/response.mts";
import type {
  TechReportQueryDtoType,
  OverviewQueryDtoType,
  CustomerReportQueryDtoType,
} from "./dto.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";

function parsedQuery<T>(req: Request): T {
  return (
    ((req as any).parsedQuery as T | undefined) ?? (req.query as unknown as T)
  );
}

class ReportsController {
  getOverview = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<OverviewQueryDtoType>(req);
    const result = await reportsService.getOverview(query);
    HttpResponse.ok(res, result, "Overview report fetched successfully");
  };

  getTechReport = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);
    const message =
      result.type === "detail"
        ? "Technician detail fetched successfully"
        : "Technician report fetched successfully";
    HttpResponse.ok(res, result, message);
  };

  getCustomerReport = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<CustomerReportQueryDtoType>(req);
    const result = await reportsService.getCustomerReport(query);
    const message =
      result.type === "detail"
        ? "Customer detail fetched successfully"
        : "Customer report fetched successfully";
    HttpResponse.ok(res, result, message);
  };
  getMyReport = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<OverviewQueryDtoType>(req);
    const technicianId = (req as AuthRequest).user.id;
    const result = await reportsService.getMyTechReport(query, technicianId);
    HttpResponse.ok(res, result, "My report fetched");
  };

  // Overview export endpoints
  exportOverviewExcel = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<OverviewQueryDtoType>(req);
    const result = await reportsService.getOverview(query);
    const buffer = await reportsExportService.exportOverviewToExcel(
      result.data,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Overview_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportOverviewCsv = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<OverviewQueryDtoType>(req);
    const result = await reportsService.getOverview(query);
    const csv = reportsExportService.exportOverviewToCsv(result.data);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="overview_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportOverviewPdf = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<OverviewQueryDtoType>(req);
    const result = await reportsService.getOverview(query);
    const buffer = await reportsExportService.exportOverviewToPdf(result.data);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Overview_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  // Leaderboard export endpoints - uses /technicians endpoint with list mode
  exportLeaderboardExcel = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "list") {
      res
        .status(400)
        .json({ message: "Invalid report type for leaderboard export" });
      return;
    }

    const buffer = await reportsExportService.exportLeaderboardToExcel(
      result.leaderboard,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Leaderboard_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportLeaderboardCsv = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "list") {
      res
        .status(400)
        .json({ message: "Invalid report type for leaderboard export" });
      return;
    }

    const csv = reportsExportService.exportLeaderboardToCsv(result.leaderboard);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="leaderboard_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportLeaderboardPdf = async (req: Request, res: Response): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "list") {
      res
        .status(400)
        .json({ message: "Invalid report type for leaderboard export" });
      return;
    }

    const buffer = await reportsExportService.exportLeaderboardToPdf(
      result.leaderboard,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Leaderboard_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  // Site Overview export endpoints - uses /technicians endpoint with list mode
  exportSiteOverviewExcel = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "list") {
      res
        .status(400)
        .json({ message: "Invalid report type for site overview export" });
      return;
    }

    const buffer = await reportsExportService.exportSiteOverviewToExcel(
      result.siteOverview,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="SiteOverview_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportSiteOverviewCsv = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "list") {
      res
        .status(400)
        .json({ message: "Invalid report type for site overview export" });
      return;
    }

    const csv = reportsExportService.exportSiteOverviewToCsv(
      result.siteOverview,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="site_overview_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportSiteOverviewPdf = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "list") {
      res
        .status(400)
        .json({ message: "Invalid report type for site overview export" });
      return;
    }

    const buffer = await reportsExportService.exportSiteOverviewToPdf(
      result.siteOverview,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="SiteOverview_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  // Technician Detail export endpoints
  exportTechnicianDetailExcel = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "detail") {
      res
        .status(400)
        .json({ message: "Invalid report type for technician detail export" });
      return;
    }

    const buffer = await reportsExportService.exportTechnicianDetailToExcel(
      result.data,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="TechnicianDetail_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportTechnicianDetailCsv = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "detail") {
      res
        .status(400)
        .json({ message: "Invalid report type for technician detail export" });
      return;
    }

    const csv = reportsExportService.exportTechnicianDetailToCsv(result.data);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="technician_detail_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportTechnicianDetailPdf = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const query = parsedQuery<TechReportQueryDtoType>(req);
    const result = await reportsService.getTechReport(query);

    if (result.type !== "detail") {
      res
        .status(400)
        .json({ message: "Invalid report type for technician detail export" });
      return;
    }

    const buffer = await reportsExportService.exportTechnicianDetailToPdf(
      result.data,
    );

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="TechnicianDetail_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };
}

export default new ReportsController();

// ─────────────────────────────────────────────────────────────────────────────
// src/modules/reports/reports.router.mts
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/reports/overview
//   ?preset= | ?from=&to=
//
// GET /api/v1/reports/technicians
//   ?technicianId= → detail | otherwise → list
//   ?preset= | from/to | ?city= | ?search= | ?page= | ?limit=
//
// GET /api/v1/reports/customers
//   ?customerId= → detail | otherwise → list
//   ?preset= | from/to | ?city= | ?categoryId= | ?search= | ?page= | ?limit=
// ─────────────────────────────────────────────────────────────────────────────
