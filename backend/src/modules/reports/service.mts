// src/modules/reports/reports.service.mts
import { AppError } from "@/middlewares/error.middleware.mts";
import reportsRepository from "./repository.mts";
import { resolvePreset } from "./dto.mts";
import type {
  TechReportQueryDtoType,
  OverviewQueryDtoType,
  CustomerReportQueryDtoType,
} from "./dto.mts";
import type {
  TechReportResponse,
  OverviewReportResponse,
  CustomerReportResponse,
} from "./interface.mts";
import { endOfDay } from "date-fns/endOfDay";
import { startOfDay } from "date-fns/startOfDay";
import type { JWTPayload } from "@/lib/jwt.mts";
import { resolveBranchFilter } from "@/lib/branch-scope.mts";

function resolvePeriod(query: {
  preset?: string;
  from?: Date;
  to?: Date;
  date?: string;
}): {
  from: Date;
  to: Date;
} {
  // Single date picker — ?date=2025-06-15
  if (query.date) {
    const d = new Date(query.date);
    return { from: startOfDay(d), to: endOfDay(d) };
  }
  if (query.preset) return resolvePreset(query.preset);
  if (query.from && query.to) return { from: query.from, to: query.to };
  return resolvePreset("this_month");
}

class ReportsService {
  // ── Overview ─────────────────────────────────────────────────────────────
  async getOverview(
    query: OverviewQueryDtoType,
    actor: JWTPayload,
  ): Promise<OverviewReportResponse> {
    const { from, to } = resolvePeriod(query);
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const data = await reportsRepository.getOverviewReport(
      from,
      to,
      branchFilter,
    );
    return { type: "overview", data };
  }

  // ── Technician report (list or detail) ────────────────────────────────────
  async getTechReport(
    query: TechReportQueryDtoType,
    actor: JWTPayload,
  ): Promise<TechReportResponse> {
    const { from, to } = resolvePeriod(query);
    const branchFilter = await resolveBranchFilter(actor, query.branchId);

    if (query.technicianId) {
      const data = await reportsRepository.getTechnicianDetail(
        query.technicianId,
        from,
        to,
        branchFilter,
      );
      if (!data) throw new AppError("Technician not found", 404);
      return { type: "detail", data };
    }

    const [{ data, total }, siteOverview, leaderboard] = await Promise.all([
      reportsRepository.getTechnicianSummaryList(from, to, {
        city: query.city,
        search: query.search,
        page: query.page,
        limit: query.limit,
        branchFilter,
      }),
      reportsRepository.getSiteOverview(from, to, {
        city: query.city,
        branchFilter,
      }),
      reportsRepository.getLeaderboard(from, to, query.city, branchFilter),
    ]);

    return {
      type: "list",
      summary: {
        period: { from, to },
        data,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
          totalPages: Math.ceil(total / query.limit),
        },
      },
      siteOverview,
      leaderboard,
    };
  }

  // ── Customer report (list or detail) ─────────────────────────────────────
  async getCustomerReport(
    query: CustomerReportQueryDtoType,
    actor: JWTPayload,
  ): Promise<CustomerReportResponse> {
    const { from, to } = resolvePeriod(query);
    const branchFilter = await resolveBranchFilter(actor, query.branchId);

    if (query.customerId) {
      const data = await reportsRepository.getCustomerDetail(
        query.customerId,
        from,
        to,
        branchFilter,
      );
      if (!data) throw new AppError("Customer not found", 404);
      return { type: "detail", data };
    }

    const { data, totals, total } = await reportsRepository.getCustomerList(
      from,
      to,
      {
        city: query.city,
        search: query.search,
        categoryId: query.categoryId,
        page: query.page,
        limit: query.limit,
        branchFilter,
      },
    );

    return {
      type: "list",
      data,
      totals,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }
  async getMyTechReport(
    query: OverviewQueryDtoType,
    technicianId: string,
    actor: JWTPayload,
  ): Promise<TechReportResponse> {
    const { from, to } = resolvePeriod(query);
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const data = await reportsRepository.getTechnicianDetail(
      technicianId,
      from,
      to,
      branchFilter,
    );
    if (!data) throw new AppError("Not found", 404);
    return { type: "detail", data };
  }
}

export default new ReportsService();
