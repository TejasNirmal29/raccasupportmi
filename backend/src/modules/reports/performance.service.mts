// src/modules/reports/performance.service.mts

import { LeaveStatus, Prisma } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { resolveBranchFilter } from "@/lib/branch-scope.mts";
import {
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isWeekend,
  startOfDay,
  endOfDay,
} from "date-fns";
import { resolvePreset } from "./dto.mts";

export type PerformanceCockpitQuery = {
  branchId?: string;
  preset?: string;
  from?: Date;
  to?: Date;
};

function branchWhere(
  filter: Awaited<ReturnType<typeof resolveBranchFilter>>,
): Prisma.StringFilter | string | undefined {
  if (!("branchId" in filter)) return undefined;
  return filter.branchId;
}

function resolvePeriod(query: PerformanceCockpitQuery): { from: Date; to: Date } {
  if (query.from && query.to) {
    return { from: startOfDay(query.from), to: endOfDay(query.to) };
  }
  if (query.preset) return resolvePreset(query.preset);
  return { from: startOfMonth(new Date()), to: endOfMonth(new Date()) };
}

class PerformanceCockpitService {
  async getCockpit(query: PerformanceCockpitQuery, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId = branchWhere(branchFilter);
    const { from: periodStart, to: periodEnd } = resolvePeriod(query);

    const createdInPeriod = {
      createdAt: { gte: periodStart, lte: periodEnd },
    };

    const ticketWhere: Prisma.TicketWhereInput = {
      ...(branchId ? { branchId } : {}),
      ...createdInPeriod,
    };
    const quotationWhere: Prisma.QuotationWhereInput = {
      isDeleted: false,
      ...(branchId ? { branchId } : {}),
      ...createdInPeriod,
    };
    const poWhere: Prisma.PurchaseOrderWhereInput = {
      isDeleted: false,
      ...(branchId ? { branchId } : {}),
      ...createdInPeriod,
    };
    const customerPoWhere: Prisma.CustomerPurchaseOrderWhereInput = {
      isDeleted: false,
      ...(branchId ? { branchId } : {}),
      ...createdInPeriod,
    };
    const movementWhere: Prisma.InventoryMovementWhereInput = {
      ...(branchId ? { branchId } : {}),
      ...createdInPeriod,
    };
    const expenseWhere: Prisma.ExpenseReportWhereInput = {
      ...(branchId ? { branchId } : {}),
      ...createdInPeriod,
    };
    const leaveWhere: Prisma.LeaveRequestWhereInput = {
      status: LeaveStatus.PENDING,
      ...(branchId ? { branchId } : {}),
    };

    const warrantyWhere: Prisma.WarrantyWhereInput = {
      createdAt: { gte: periodStart, lte: periodEnd },
      ...(branchId
        ? {
            customer: {
              homeBranchId:
                typeof branchId === "string" ? branchId : { in: branchId.in },
            },
          }
        : {}),
    };

    const [
      ticketsByStatus,
      quotationsByStatus,
      purchaseOrdersByStatus,
      customerPosByStatus,
      inventoryMovementsCount,
      expensesByStatus,
      warrantiesByStatus,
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
      prisma.warranty.groupBy({
        by: ["status"],
        where: warrantyWhere,
        _count: { _all: true },
      }),
      prisma.leaveRequest.count({ where: leaveWhere }),
      prisma.clockLog.groupBy({
        by: ["technicianId"],
        where: {
          technicianId: { not: null },
          date: { gte: periodStart, lte: periodEnd },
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
      start: periodStart,
      end: periodEnd > new Date() ? new Date() : periodEnd,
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
      period: {
        from: periodStart.toISOString(),
        to: periodEnd.toISOString(),
      },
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
      warranties: {
        byStatus: toMap(warrantiesByStatus),
        total: warrantiesByStatus.reduce((s, r) => s + r._count._all, 0),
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
