// src/modules/reports/reports.controller.mts
import { Request, Response } from "express";
import reportsService from "./service.mts";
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
