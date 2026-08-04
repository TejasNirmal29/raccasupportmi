// src/modules/reports/performance.service.mts

import { LeaveStatus, Prisma } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { resolveBranchFilter } from "@/lib/branch-scope.mts";
import { startOfMonth, endOfMonth, eachDayOfInterval, isWeekend } from "date-fns";

export type PerformanceCockpitQuery = {
  branchId?: string;
};

function branchWhere(
  filter: Awaited<ReturnType<typeof resolveBranchFilter>>,
): Prisma.StringFilter | string | undefined {
  if (!("branchId" in filter)) return undefined;
  return filter.branchId;
}

class PerformanceCockpitService {
  async getCockpit(query: PerformanceCockpitQuery, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId = branchWhere(branchFilter);

    const ticketWhere: Prisma.TicketWhereInput = {
      ...(branchId ? { branchId } : {}),
    };
    const quotationWhere: Prisma.QuotationWhereInput = {
      isDeleted: false,
      ...(branchId ? { branchId } : {}),
    };
    const poWhere: Prisma.PurchaseOrderWhereInput = {
      isDeleted: false,
      ...(branchId ? { branchId } : {}),
    };
    const customerPoWhere: Prisma.CustomerPurchaseOrderWhereInput = {
      isDeleted: false,
      ...(branchId ? { branchId } : {}),
    };
    const movementWhere: Prisma.InventoryMovementWhereInput = {
      ...(branchId ? { branchId } : {}),
    };
    const expenseWhere: Prisma.ExpenseReportWhereInput = {
      ...(branchId ? { branchId } : {}),
    };
    const leaveWhere: Prisma.LeaveRequestWhereInput = {
      status: LeaveStatus.PENDING,
      ...(branchId ? { branchId } : {}),
    };

    const monthStart = startOfMonth(new Date());
    const monthEnd = endOfMonth(new Date());

    const [
      ticketsByStatus,
      quotationsByStatus,
      purchaseOrdersByStatus,
      customerPosByStatus,
      inventoryMovementsCount,
      expensesByStatus,
      leavePending,
      clockedDays,
      activeTechnicians,
    ] = await Promise.all([
      prisma.ticket.groupBy({
        by: ["status"],
        where: ticketWhere,
        _count: { _all: true },
      }),
      prisma.quotation.groupBy({
        by: ["status"],
        where: quotationWhere,
        _count: { _all: true },
      }),
      prisma.purchaseOrder.groupBy({
        by: ["status"],
        where: poWhere,
        _count: { _all: true },
      }),
      prisma.customerPurchaseOrder.groupBy({
        by: ["status"],
        where: customerPoWhere,
        _count: { _all: true },
      }),
      prisma.inventoryMovement.count({ where: movementWhere }),
      prisma.expenseReport.groupBy({
        by: ["status"],
        where: expenseWhere,
        _count: { _all: true },
      }),
      prisma.leaveRequest.count({ where: leaveWhere }),
      prisma.clockLog.groupBy({
        by: ["technicianId"],
        where: {
          date: { gte: monthStart, lte: monthEnd },
          ...(branchId ? { branchId } : {}),
        },
        _count: { _all: true },
      }),
      prisma.technician.count({
        where: {
          isActive: true,
          ...(branchId
            ? {
                technicianBranches: {
                  some: {
                    branchId:
                      typeof branchId === "string"
                        ? branchId
                        : { in: branchId.in },
                  },
                },
              }
            : {}),
        },
      }),
    ]);

    const workingDays = eachDayOfInterval({
      start: monthStart,
      end: monthEnd > new Date() ? new Date() : monthEnd,
    }).filter((d) => !isWeekend(d)).length;

    const totalPossible =
      activeTechnicians > 0 && workingDays > 0
        ? activeTechnicians * workingDays
        : 0;
    const totalClocked = clockedDays.reduce(
      (sum, row) => sum + row._count._all,
      0,
    );
    const attendancePercent =
      totalPossible > 0
        ? Math.round((totalClocked / totalPossible) * 1000) / 10
        : null;

    const toMap = <T extends string>(
      rows: Array<{ status: T; _count: { _all: number } }>,
    ) =>
      Object.fromEntries(rows.map((r) => [r.status, r._count._all])) as Record<
        T,
        number
      >;

    return {
      branchId: typeof branchId === "string" ? branchId : null,
      tickets: {
        byStatus: toMap(ticketsByStatus),
        total: ticketsByStatus.reduce((s, r) => s + r._count._all, 0),
      },
      quotations: {
        byStatus: toMap(quotationsByStatus),
        total: quotationsByStatus.reduce((s, r) => s + r._count._all, 0),
      },
      purchaseOrders: {
        byStatus: toMap(purchaseOrdersByStatus),
        total: purchaseOrdersByStatus.reduce((s, r) => s + r._count._all, 0),
      },
      customerPurchaseOrders: {
        byStatus: toMap(customerPosByStatus),
        total: customerPosByStatus.reduce((s, r) => s + r._count._all, 0),
      },
      inventoryMovementsCount,
      expenses: {
        byStatus: toMap(expensesByStatus),
        total: expensesByStatus.reduce((s, r) => s + r._count._all, 0),
      },
      attendance: {
        percent: attendancePercent,
        clockedDays: totalClocked,
        possibleDays: totalPossible,
        activeTechnicians,
        workingDaysInPeriod: workingDays,
      },
      leavePending,
    };
  }
}

export default new PerformanceCockpitService();
