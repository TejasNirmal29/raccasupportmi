import { prisma } from "@/lib/prisma.mts";
import { QuotationStatus } from "@prisma/client.ts";

export interface QuotationStatsQuery {
  dateFrom?: Date;
  dateTo?: Date;
  createdByTechId?: string;
  branchId?: string | { in: string[] };
}

export interface QuotationStats {
  countsByStatus: Record<QuotationStatus, number>;
  totalRevenue: number;
  conversionRate: number;
  pendingApproval: number;
  monthlyBreakdown: {
    month: string;
    count: number;
    revenue: number;
  }[];
  topCustomers: {
    customerId: string;
    companyName: string;
    count: number;
    revenue: number;
  }[];
}

const REVENUE_STATUSES: QuotationStatus[] = [
  QuotationStatus.ACCEPTED,
  QuotationStatus.CONVERTED,
];

function dec(v: { toNumber?: () => number } | number | null | undefined): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return Number(v);
}

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

class QuotationStatsService {
  async getStats(query: QuotationStatsQuery = {}): Promise<QuotationStats> {
    const where: {
      isDeleted: false;
      issueDate?: { gte?: Date; lte?: Date };
      createdByTechId?: string;
      branchId?: string | { in: string[] };
    } = { isDeleted: false };

    if (query.createdByTechId) {
      where.createdByTechId = query.createdByTechId;
    }
    if (query.branchId) {
      where.branchId = query.branchId;
    }

    if (query.dateFrom || query.dateTo) {
      where.issueDate = {};
      if (query.dateFrom) where.issueDate.gte = query.dateFrom;
      if (query.dateTo) where.issueDate.lte = query.dateTo;
    }

    const [rows, pendingApproval] = await Promise.all([
      prisma.quotation.findMany({
        where,
        select: {
          status: true,
          grandTotal: true,
          issueDate: true,
          customerId: true,
          customer: { select: { companyName: true } },
        },
      }),
      prisma.quotationApproval.count({
        where: {
          status: "PENDING",
          quotation: {
            isDeleted: false,
            ...(where.createdByTechId
              ? { createdByTechId: where.createdByTechId }
              : {}),
            ...(where.branchId ? { branchId: where.branchId } : {}),
            ...(where.issueDate ? { issueDate: where.issueDate } : {}),
          },
        },
      }),
    ]);

    const countsByStatus = Object.values(QuotationStatus).reduce(
      (acc, status) => {
        acc[status] = 0;
        return acc;
      },
      {} as Record<QuotationStatus, number>,
    );

    let totalRevenue = 0;
    let sentCount = 0;
    let convertedCount = 0;

    const monthlyMap = new Map<string, { count: number; revenue: number }>();
    const customerMap = new Map<
      string,
      { companyName: string; count: number; revenue: number }
    >();

    for (const row of rows) {
      countsByStatus[row.status] += 1;

      if (REVENUE_STATUSES.includes(row.status)) {
        const amount = dec(row.grandTotal);
        totalRevenue += amount;

        const mk = monthKey(row.issueDate);
        const month = monthlyMap.get(mk) ?? { count: 0, revenue: 0 };
        month.count += 1;
        month.revenue += amount;
        monthlyMap.set(mk, month);

        const cust = customerMap.get(row.customerId) ?? {
          companyName: row.customer.companyName,
          count: 0,
          revenue: 0,
        };
        cust.count += 1;
        cust.revenue += amount;
        customerMap.set(row.customerId, cust);
      }

      if (
        row.status === QuotationStatus.SENT ||
        row.status === QuotationStatus.ACCEPTED ||
        row.status === QuotationStatus.CONVERTED
      ) {
        sentCount += 1;
      }
      if (row.status === QuotationStatus.CONVERTED) {
        convertedCount += 1;
      }
    }

    const monthlyBreakdown = [...monthlyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, v]) => ({ month, ...v }));

    const topCustomers = [...customerMap.entries()]
      .map(([customerId, v]) => ({ customerId, ...v }))
      .sort((a, b) => b.revenue - a.revenue || b.count - a.count)
      .slice(0, 10);

    const conversionRate =
      sentCount > 0 ? Math.round((convertedCount / sentCount) * 10000) / 100 : 0;

    return {
      countsByStatus,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      conversionRate,
      pendingApproval,
      monthlyBreakdown,
      topCustomers,
    };
  }
}

export default new QuotationStatsService();
