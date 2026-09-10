// src/modules/reports/reports.repository.mts
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import { eachDayOfInterval, format } from "date-fns";
import type {
  TicketSummary,
  LeaderboardEntry,
  SiteOverviewRow,
  SiteOverviewReport,
  TechnicianDetailReport,
  TechnicianSummaryRow,
  ClockLogEntry,
  OverviewReport,
  OverviewKpis,
  CategoryBreakdown,
  CityBreakdown,
  DailyTrend,
  CustomerDetailReport,
  RecentTicketRow,
} from "./interface.mts";

import type { BranchFilter } from "@/lib/branch-scope.mts";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function initials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function ticketBranchExtra(filter: BranchFilter = {}): Prisma.TicketWhereInput {
  if (!("branchId" in filter)) return {};
  return { branchId: filter.branchId };
}

function clockBranchExtra(filter: BranchFilter = {}): Prisma.ClockLogWhereInput {
  if (!("branchId" in filter)) return {};
  return { branchId: filter.branchId };
}

function sqlTicketBranch(filter: BranchFilter = {}): Prisma.Sql {
  if (!("branchId" in filter)) return Prisma.empty;
  if (typeof filter.branchId === "string") {
    return Prisma.sql` AND "branchId" = ${filter.branchId}`;
  }
  const ids = filter.branchId.in;
  if (!ids.length) return Prisma.sql` AND FALSE`;
  return Prisma.sql` AND "branchId" IN (${Prisma.join(ids)})`;
}

function ticketWhere(
  from: Date,
  to: Date,
  extra: Prisma.TicketWhereInput = {},
): Prisma.TicketWhereInput {
  return { createdAt: { gte: from, lte: to }, ...extra };
}

/** Match tickets by assignment join and/or legacy Ticket.technicianId. */
function ticketsForTechnician(
  technicianId: string,
): Prisma.TicketWhereInput {
  return {
    OR: [
      { technicianId },
      { ticketAssignments: { some: { technicianId } } },
    ],
  };
}

function sqlTicketBranchAliased(
  filter: BranchFilter = {},
  alias = "t",
): Prisma.Sql {
  if (!("branchId" in filter)) return Prisma.empty;
  const col = Prisma.raw(`"${alias}"."branchId"`);
  if (typeof filter.branchId === "string") {
    return Prisma.sql` AND ${col} = ${filter.branchId}`;
  }
  const ids = filter.branchId.in;
  if (!ids.length) return Prisma.sql` AND FALSE`;
  return Prisma.sql` AND ${col} IN (${Prisma.join(ids)})`;
}

function buildSummary(
  rows: { status: string; _count: number }[],
): TicketSummary {
  const get = (s: string) => rows.find((r) => r.status === s)?._count ?? 0;
  const total = rows.reduce((a, r) => a + r._count, 0);
  const done = get("DONE");
  return {
    total,
    done,
    pending: get("PENDING"),
    partialDone: get("PARTIAL_DONE"),
    completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
  };
}

async function groupTicketsByStatus(
  where: Prisma.TicketWhereInput,
  groupField: string,
): Promise<{ key: string; status: string; _count: number }[]> {
  const rows = await prisma.ticket.groupBy({
    by: [groupField, "status"] as any,
    where,
    orderBy: [],
    _count: { _all: true },
  });
  return (rows as any[]).map((r) => ({
    key: r[groupField] as string,
    status: r.status as string,
    _count: r._count._all as number,
  }));
}

/**
 * Attribute tickets to technicians via ticket_assignments and legacy
 * tickets.technicianId (create/assign often leaves the legacy column null).
 */
async function groupTicketsByAssignedTechnician(
  from: Date,
  to: Date,
  technicianIds: string[],
  branchFilter: BranchFilter = {},
): Promise<{ key: string; status: string; _count: number }[]> {
  if (!technicianIds.length) return [];

  const branchSql = sqlTicketBranchAliased(branchFilter, "t");
  const rows = await prisma.$queryRaw<
    { key: string; status: string; cnt: number | bigint }[]
  >`
    SELECT assignee_id AS key, status, COUNT(*)::int AS cnt
    FROM (
      SELECT ta."technicianId" AS assignee_id, t.id AS ticket_id, t.status
      FROM tickets t
      INNER JOIN ticket_assignments ta ON ta."ticketId" = t.id
      WHERE t."createdAt" >= ${from}
        AND t."createdAt" <= ${to}
        AND ta."technicianId" IN (${Prisma.join(technicianIds)})
        ${branchSql}
      UNION
      SELECT t."technicianId" AS assignee_id, t.id AS ticket_id, t.status
      FROM tickets t
      WHERE t."createdAt" >= ${from}
        AND t."createdAt" <= ${to}
        AND t."technicianId" IN (${Prisma.join(technicianIds)})
        ${branchSql}
    ) attributed
    GROUP BY assignee_id, status
  `;

  return rows.map((r) => ({
    key: r.key,
    status: r.status,
    _count: Number(r.cnt),
  }));
}

// ─── Repository ───────────────────────────────────────────────────────────────

class ReportsRepository {
  // ═══════════════════════════════════════════════════════════════════════════
  //  OVERVIEW  — cross-entity KPIs for super-admin dashboard
  // ═══════════════════════════════════════════════════════════════════════════

  async getOverviewReport(
    from: Date,
    to: Date,
    branchFilter: BranchFilter = {},
  ): Promise<OverviewReport> {
    const tWhere = ticketWhere(from, to, ticketBranchExtra(branchFilter));
    const branchSql = sqlTicketBranch(branchFilter);

    // src/modules/reports/reports.repository.mts  — getOverviewReport(), Promise.all

    const [
      allTicketStatuses,
      activeTechCount,
      totalTechCount, // was: prisma.technician.count() — no filter → total, correct
      activeCustomerCount,
      totalCustomerCount,
      productCategories, // ← THIS was the broken slot
      dailyRaw,
      topCustomerRows,
    ] = await Promise.all([
      // 1. All ticket status counts in period
      prisma.ticket.groupBy({
        by: ["status"],
        where: tWhere,
        _count: { _all: true },
      }),

      // 2. Active technician count
      prisma.technician.count({ where: { isActive: true } }),

      // 3. Total technician count  (was swapped with slot 4)
      prisma.technician.count(),

      // 4. Active customers = distinct customers with a ticket in the period
      prisma.ticket
        .findMany({
          where: tWhere,
          select: { customerId: true },
          distinct: ["customerId"],
        })
        .then((rows) => rows.length),

      // 5. Total active customers  (was swapped with slot 3)
      prisma.customer.count({ where: { isActive: true } }),

      // 6. FIX: was a duplicate groupBy("status") — must group by productCategoryId + status
      prisma.ticket.groupBy({
        by: ["productCategoryId", "status"] as any,
        where: tWhere,
        _count: { _all: true },
        orderBy: [],
      }),

      // 7. Daily trend raw query
      prisma.$queryRaw<{ day: Date; status: string; cnt: bigint }[]>`
    SELECT DATE_TRUNC('day', "createdAt") AS day, status, COUNT(*)::int AS cnt
    FROM tickets
    WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
    ${branchSql}
    GROUP BY 1, 2
    ORDER BY 1
  `,

      // 8. Top customers by ticket volume
      prisma.ticket.groupBy({
        by: ["customerId", "status"] as any,
        where: tWhere,
        _count: { _all: true },
        orderBy: [],
      }),
    ]);

    // ── KPIs ────────────────────────────────────────────────────────────────
    const statusMap = new Map(
      allTicketStatuses.map((r: any) => [
        r.status as string,
        r._count._all as number,
      ]),
    );
    const totalTickets = [...statusMap.values()].reduce((a, v) => a + v, 0);
    const done = statusMap.get("DONE") ?? 0;
    const pending = statusMap.get("PENDING") ?? 0;
    const partialDone = statusMap.get("PARTIAL_DONE") ?? 0;

    const kpis: OverviewKpis = {
      totalTickets,
      pending,
      partialDone,
      done,
      completionRate:
        totalTickets > 0 ? Math.round((done / totalTickets) * 100) : 0,
      activeTechnicians: activeTechCount,
      totalTechnicians: totalTechCount,
      activeCustomers: activeCustomerCount,
      totalCustomers: totalCustomerCount, // active customers with tickets
    };

    // ── Daily Trend ─────────────────────────────────────────────────────────
    const dayMap = new Map<
      string,
      { total: number; done: number; pending: number }
    >();
    for (const r of dailyRaw) {
      const key = format(new Date(r.day), "yyyy-MM-dd");
      if (!dayMap.has(key)) dayMap.set(key, { total: 0, done: 0, pending: 0 });
      const entry = dayMap.get(key)!;
      const cnt = Number(r.cnt);
      entry.total += cnt;
      if (r.status === "DONE") entry.done += cnt;
      if (r.status === "PENDING") entry.pending += cnt;
    }
    const dailyTrend: DailyTrend[] = eachDayOfInterval({
      start: from,
      end: to,
    }).map((day) => {
      const key = format(day, "yyyy-MM-dd");
      return {
        date: key,
        ...(dayMap.get(key) ?? { total: 0, done: 0, pending: 0 }),
      };
    });

    // ── By Category ─────────────────────────────────────────────────────────
    const catIds = [
      ...new Set(
        (productCategories as any[]).map(
          (r: any) => r.productCategoryId as string,
        ),
      ),
    ];
    const cats = await prisma.productCategory.findMany({
      where: { id: { in: catIds } },
      select: { id: true, name: true },
    });
    const catNameMap = new Map(cats.map((c) => [c.id, c.name]));

    const catAgg = new Map<
      string,
      { total: number; done: number; pending: number }
    >();
    for (const r of productCategories as any[]) {
      const id = r.productCategoryId as string;
      if (!catAgg.has(id)) catAgg.set(id, { total: 0, done: 0, pending: 0 });
      const entry = catAgg.get(id)!;
      const cnt = r._count._all as number;
      entry.total += cnt;
      if (r.status === "DONE") entry.done += cnt;
      if (r.status === "PENDING") entry.pending += cnt;
    }

    const byCategory: CategoryBreakdown[] = [...catAgg.entries()]
      .map(([id, v]) => ({
        categoryId: id,
        categoryName: catNameMap.get(id) ?? id,
        total: v.total,
        done: v.done,
        pending: v.pending,
        completionRate: v.total > 0 ? Math.round((v.done / v.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    // ── By City ─────────────────────────────────────────────────────────────
    const techsByCity = await prisma.technician.groupBy({
      by: ["city"] as any,
      where: { isActive: true },
      _count: { _all: true },
    });

    const cityBranchSql = sqlTicketBranchAliased(branchFilter, "t");

    const cityTickets = await prisma.$queryRaw<
      { city: string; status: string; cnt: bigint }[]
    >`
      SELECT city, status, COUNT(*)::int AS cnt
      FROM (
        SELECT DISTINCT t.id AS ticket_id, t2.city, t.status
        FROM tickets t
        INNER JOIN ticket_assignments ta ON ta."ticketId" = t.id
        INNER JOIN technicians t2 ON ta."technicianId" = t2.id
        WHERE t."createdAt" >= ${from} AND t."createdAt" <= ${to}
          AND ta."technicianId" IS NOT NULL
          ${cityBranchSql}
        UNION
        SELECT DISTINCT t.id AS ticket_id, t2.city, t.status
        FROM tickets t
        INNER JOIN technicians t2 ON t."technicianId" = t2.id
        WHERE t."createdAt" >= ${from} AND t."createdAt" <= ${to}
          AND t."technicianId" IS NOT NULL
          ${cityBranchSql}
      ) attributed
      GROUP BY city, status
    `;

    const cityMap = new Map<
      string,
      { techCount: number; total: number; done: number }
    >();
    for (const r of techsByCity as any[]) {
      const city = r.city as string;
      cityMap.set(city, {
        techCount: r._count._all as number,
        total: 0,
        done: 0,
      });
    }
    for (const r of cityTickets) {
      const city = r.city;
      if (!cityMap.has(city))
        cityMap.set(city, { techCount: 0, total: 0, done: 0 });
      const entry = cityMap.get(city)!;
      const cnt = Number(r.cnt);
      entry.total += cnt;
      if (r.status === "DONE") entry.done += cnt;
    }

    const byCity: CityBreakdown[] = [...cityMap.entries()]
      .map(([city, v]) => ({
        city,
        totalTechnicians: v.techCount,
        totalTickets: v.total,
        done: v.done,
        completionRate: v.total > 0 ? Math.round((v.done / v.total) * 100) : 0,
      }))
      .sort((a, b) => b.totalTickets - a.totalTickets)
      .slice(0, 10);

    // ── Top Technicians (leaderboard top 5) ─────────────────────────────────
    const topTechnicians = await this.getLeaderboard(
      from,
      to,
      undefined,
      branchFilter,
    );

    // ── Top Customers ────────────────────────────────────────────────────────
    const custAgg = new Map<string, { status: string; _count: number }[]>();
    for (const r of topCustomerRows as any[]) {
      const id = r.customerId as string;
      if (!custAgg.has(id)) custAgg.set(id, []);
      custAgg
        .get(id)!
        .push({ status: r.status as string, _count: r._count._all as number });
    }
    const topCustIds = [...custAgg.entries()]
      .map(([id, rows]) => ({
        id,
        total: rows.reduce((a, r) => a + r._count, 0),
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
      .map((e) => e.id);

    const topCusts = await prisma.customer.findMany({
      where: { id: { in: topCustIds } },
      select: {
        id: true,
        companyName: true,
        city: true,
        category: { select: { name: true } },
      },
    });

    return {
      period: { from, to },
      kpis,
      dailyTrend,
      byCategory,
      byCity,
      topTechnicians: topTechnicians.slice(0, 5),
      topCustomers: topCusts.map((c) => ({
        id: c.id,
        companyName: c.companyName,
        city: c.city,
        category: c.category.name,
        totalTickets: custAgg.get(c.id)?.reduce((a, r) => a + r._count, 0) ?? 0,
      })),
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  LEADERBOARD
  // ═══════════════════════════════════════════════════════════════════════════

  async getLeaderboard(
    from: Date,
    to: Date,
    city?: string,
    branchFilter: BranchFilter = {},
  ): Promise<LeaderboardEntry[]> {
    const technicians = await prisma.technician.findMany({
      where: {
        isActive: true,
        ...(city && { city: { contains: city, mode: "insensitive" } }),
      },
      select: { id: true, techId: true, fullName: true, city: true },
      orderBy: { fullName: "asc" },
    });
    if (technicians.length === 0) return [];

    const ids = technicians.map((t) => t.id);
    const [ticketRows, clockLogs] = await Promise.all([
      groupTicketsByAssignedTechnician(from, to, ids, branchFilter),
      prisma.clockLog.findMany({
        where: {
          technicianId: { in: ids },
          date: { gte: from, lte: to },
          ...clockBranchExtra(branchFilter),
        },
        select: {
          technicianId: true,
          date: true,
          clockIn: true,
          clockOut: true,
        },
      }),
    ]);

    // hours per technician (sum segments; days = unique dates)
    const hoursMap = new Map<string, { total: number; days: Set<string> }>();
    for (const cl of clockLogs) {
      if (!cl.technicianId) continue;
      if (!hoursMap.has(cl.technicianId))
        hoursMap.set(cl.technicianId, { total: 0, days: new Set() });
      const entry = hoursMap.get(cl.technicianId)!;
      entry.days.add(format(cl.date, "yyyy-MM-dd"));
      if (cl.clockIn && cl.clockOut) {
        entry.total += (cl.clockOut.getTime() - cl.clockIn.getTime()) / 36e5;
      }
    }

    return technicians
      .map((t) => {
        const rows = ticketRows.filter((r) => r.key === t.id);
        const total = rows.reduce((a, r) => a + r._count, 0);
        const done = rows.find((r) => r.status === "DONE")?._count ?? 0;
        const pending = rows.find((r) => r.status === "PENDING")?._count ?? 0;
        const partialDone =
          rows.find((r) => r.status === "PARTIAL_DONE")?._count ?? 0;
        const hrs = hoursMap.get(t.id);
        const daysWorked = hrs?.days.size ?? 0;
        return {
          rank: 0,
          technicianId: t.id,
          techId: t.techId,
          fullName: t.fullName,
          city: t.city,
          initials: initials(t.fullName),
          totalCalls: total,
          done,
          pending,
          partialDone,
          completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
          daysWorked,
          avgHoursWorked:
            hrs && daysWorked > 0
              ? Math.round((hrs.total / daysWorked) * 100) / 100
              : null,
        };
      })
      .sort((a, b) => b.done - a.done || b.completionRate - a.completionRate)
      .map((e, i) => ({ ...e, rank: i + 1 }));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  TECHNICIAN LIST
  // ═══════════════════════════════════════════════════════════════════════════

  async getTechnicianSummaryList(
    from: Date,
    to: Date,
    opts: {
      city?: string;
      search?: string;
      page: number;
      limit: number;
      branchFilter?: BranchFilter;
    },
  ): Promise<{ data: TechnicianSummaryRow[]; total: number }> {
    const branchFilter = opts.branchFilter ?? {};
    const where: Prisma.TechnicianWhereInput = {
      isActive: true,
      ...(opts.city && { city: { contains: opts.city, mode: "insensitive" } }),
      ...(opts.search && {
        OR: [
          { fullName: { contains: opts.search, mode: "insensitive" } },
          { city: { contains: opts.search, mode: "insensitive" } },
          { techId: { contains: opts.search, mode: "insensitive" } },
        ],
      }),
    };

    const [technicians, total] = await Promise.all([
      prisma.technician.findMany({
        where,
        select: {
          id: true,
          techId: true,
          fullName: true,
          city: true,
          isActive: true,
        },
        orderBy: { fullName: "asc" },
        skip: (opts.page - 1) * opts.limit,
        take: opts.limit,
      }),
      prisma.technician.count({ where }),
    ]);

    if (technicians.length === 0) return { data: [], total };

    const ids = technicians.map((t) => t.id);
    const [ticketRows, clockLogs] = await Promise.all([
      groupTicketsByAssignedTechnician(from, to, ids, branchFilter),
      prisma.clockLog.findMany({
        where: {
          technicianId: { in: ids },
          date: { gte: from, lte: to },
          ...clockBranchExtra(branchFilter),
        },
        select: { technicianId: true, date: true },
      }),
    ]);

    const daysMap = new Map<string, Set<string>>();
    for (const cl of clockLogs) {
      if (!cl.technicianId) continue;
      if (!daysMap.has(cl.technicianId)) daysMap.set(cl.technicianId, new Set());
      daysMap.get(cl.technicianId)!.add(format(cl.date, "yyyy-MM-dd"));
    }

    const data: TechnicianSummaryRow[] = technicians.map((t) => ({
      technicianId: t.id,
      techId: t.techId,
      fullName: t.fullName,
      city: t.city,
      initials: initials(t.fullName),
      isActive: t.isActive,
      tickets: buildSummary(
        ticketRows
          .filter((r) => r.key === t.id)
          .map((r) => ({ status: r.status, _count: r._count })),
      ),
      daysWorked: daysMap.get(t.id)?.size ?? 0,
    }));

    return { data, total };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SITE OVERVIEW  (grouped by customer)
  // ═══════════════════════════════════════════════════════════════════════════

  async getSiteOverview(
    from: Date,
    to: Date,
    opts: {
      city?: string;
      technicianId?: string;
      branchFilter?: BranchFilter;
    },
  ): Promise<SiteOverviewReport> {
    const tWhere = ticketWhere(from, to, {
      ...(opts.technicianId
        ? ticketsForTechnician(opts.technicianId)
        : {}),
      ...ticketBranchExtra(opts.branchFilter ?? {}),
    });

    const rows = await groupTicketsByStatus(tWhere, "customerId");
    const customerIds = [...new Set(rows.map((r) => r.key))];

    const customers = await prisma.customer.findMany({
      where: {
        id: { in: customerIds },
        ...(opts.city && {
          city: { contains: opts.city, mode: "insensitive" },
        }),
      },
      select: {
        id: true,
        companyName: true,
        city: true,
        category: { select: { name: true } },
      },
    });

    const customerMap = new Map(customers.map((c) => [c.id, c]));

    const sites: SiteOverviewRow[] = customers
      .map((c) => ({
        customerId: c.id,
        companyName: c.companyName,
        city: c.city,
        category: c.category.name,
        tickets: buildSummary(
          rows
            .filter((r) => r.key === c.id)
            .map((r) => ({ status: r.status, _count: r._count })),
        ),
      }))
      .sort((a, b) => b.tickets.total - a.tickets.total);

    const allRows = rows
      .filter((r) => customerMap.has(r.key))
      .map((r) => ({ status: r.status, _count: r._count }));
    const totMap = new Map<string, number>();
    for (const r of allRows)
      totMap.set(r.status, (totMap.get(r.status) ?? 0) + r._count);
    const totalsRows = [...totMap.entries()].map(([status, _count]) => ({
      status,
      _count,
    }));

    return {
      period: { from, to },
      filters: { city: opts.city, technicianId: opts.technicianId },
      sites,
      totals: buildSummary(totalsRows),
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  TECHNICIAN DETAIL
  // ═══════════════════════════════════════════════════════════════════════════

  async getTechnicianDetail(
    technicianId: string,
    from: Date,
    to: Date,
    branchFilter: BranchFilter = {},
  ): Promise<TechnicianDetailReport | null> {
    const tech = await prisma.technician.findUnique({
      where: { id: technicianId },
      select: {
        id: true,
        techId: true,
        fullName: true,
        city: true,
        isActive: true,
      },
    });
    if (!tech) return null;

    const tWhere = ticketWhere(from, to, {
      ...ticketsForTechnician(technicianId),
      ...ticketBranchExtra(branchFilter),
    });

    const [statusRows, recentTickets, clockLogs, leaderboard, catRows] =
      await Promise.all([
        prisma.ticket.groupBy({
          by: ["status"],
          where: tWhere,
          _count: { _all: true },
        }),
        prisma.ticket.findMany({
          where: tWhere,
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            id: true,
            ticketNo: true,
            issueBrief: true,
            status: true,
            priority: true,
            createdAt: true,
            closedAt: true,
            customer: { select: { companyName: true } },
            productCategory: { select: { name: true } },
          },
        }),
        prisma.clockLog.findMany({
          where: {
            technicianId,
            date: { gte: from, lte: to },
            ...clockBranchExtra(branchFilter),
          },
          select: { date: true, clockIn: true, clockOut: true },
          orderBy: [{ date: "asc" }, { sequence: "asc" }],
        }),
        this.getLeaderboard(from, to, undefined, branchFilter),
        // tickets by category
        prisma.ticket.groupBy({
          by: ["productCategoryId", "status"] as any,
          where: tWhere,
          _count: { _all: true },
          orderBy: [],
        }),
      ]);

    // Timesheet — aggregate multi-visit segments per calendar day
    const clockByDay = new Map<
      string,
      { clockIn: Date | null; clockOut: Date | null; hours: number }
    >();
    for (const cl of clockLogs) {
      const key = format(cl.date, "yyyy-MM-dd");
      const entry = clockByDay.get(key) ?? {
        clockIn: null,
        clockOut: null,
        hours: 0,
      };
      if (!entry.clockIn || cl.clockIn < entry.clockIn) {
        entry.clockIn = cl.clockIn;
      }
      if (cl.clockOut && (!entry.clockOut || cl.clockOut > entry.clockOut)) {
        entry.clockOut = cl.clockOut;
      }
      if (cl.clockIn && cl.clockOut) {
        entry.hours += (cl.clockOut.getTime() - cl.clockIn.getTime()) / 36e5;
      }
      clockByDay.set(key, entry);
    }
    const timesheet: ClockLogEntry[] = eachDayOfInterval({
      start: from,
      end: to,
    }).map((day) => {
      const key = format(day, "yyyy-MM-dd");
      const log = clockByDay.get(key);
      return {
        date: key,
        clockIn: log?.clockIn ?? null,
        clockOut: log?.clockOut ?? null,
        hoursWorked:
          log && log.hours > 0 ? Math.round(log.hours * 100) / 100 : null,
      };
    });

    const daysPresent = clockByDay.size;
    const totalHours = [...clockByDay.values()].reduce(
      (acc, cl) => acc + cl.hours,
      0,
    );

    // Category breakdown
    const catIds = [
      ...new Set(
        (catRows as any[]).map((r: any) => r.productCategoryId as string),
      ),
    ];
    const catNames = await prisma.productCategory.findMany({
      where: { id: { in: catIds } },
      select: { id: true, name: true },
    });
    const catNameMap = new Map(catNames.map((c) => [c.id, c.name]));
    const catAgg = new Map<string, { total: number; done: number }>();
    for (const r of catRows as any[]) {
      const id = r.productCategoryId as string;
      if (!catAgg.has(id)) catAgg.set(id, { total: 0, done: 0 });
      const e = catAgg.get(id)!;
      e.total += r._count._all as number;
      if (r.status === "DONE") e.done += r._count._all as number;
    }
    const ticketsByCategory = [...catAgg.entries()]
      .map(([id, v]) => ({
        category: catNameMap.get(id) ?? id,
        total: v.total,
        done: v.done,
      }))
      .sort((a, b) => b.total - a.total);

    const myRows = statusRows.map((r) => ({
      status: r.status,
      _count: r._count._all,
    }));

    const recentMapped: RecentTicketRow[] = recentTickets.map((t) => ({
      id: t.id,
      ticketNo: t.ticketNo,
      issueBrief: t.issueBrief,
      status: t.status,
      priority: t.priority,
      customerName: t.customer.companyName,
      productCategory: t.productCategory.name,
      createdAt: t.createdAt,
      closedAt: t.closedAt,
    }));

    return {
      technicianId: tech.id,
      techId: tech.techId,
      fullName: tech.fullName,
      city: tech.city,
      isActive: tech.isActive,
      initials: initials(tech.fullName),
      period: { from, to },
      tickets: { ...buildSummary(myRows), recentTickets: recentMapped },
      ticketsByCategory,
      timesheet,
      timesheetSummary: {
        daysPresent,
        totalHours: Math.round(totalHours * 100) / 100,
        avgHoursPerDay:
          daysPresent > 0
            ? Math.round((totalHours / daysPresent) * 100) / 100
            : null,
      },
      leaderboard,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  CUSTOMER LIST
  // ═══════════════════════════════════════════════════════════════════════════

  async getCustomerList(
    from: Date,
    to: Date,
    opts: {
      city?: string;
      search?: string;
      categoryId?: string;
      page: number;
      limit: number;
      branchFilter?: BranchFilter;
    },
  ): Promise<{
    data: SiteOverviewRow[];
    totals: TicketSummary;
    total: number;
  }> {
    const where: Prisma.CustomerWhereInput = {
      isActive: true,
      ...(opts.city && { city: { contains: opts.city, mode: "insensitive" } }),
      ...(opts.categoryId && { categoryId: opts.categoryId }),
      ...(opts.search && {
        OR: [
          { companyName: { contains: opts.search, mode: "insensitive" } },
          { city: { contains: opts.search, mode: "insensitive" } },
        ],
      }),
    };

    const customers = await prisma.customer.findMany({
      where,
      select: {
        id: true,
        companyName: true,
        city: true,
        category: { select: { name: true } },
      },
    });

    if (customers.length === 0) {
      return {
        data: [],
        totals: buildSummary([]),
        total: 0,
      };
    }

    const ids = customers.map((c) => c.id);
    const rows = await groupTicketsByStatus(
      ticketWhere(from, to, {
        customerId: { in: ids },
        ...ticketBranchExtra(opts.branchFilter ?? {}),
      }),
      "customerId",
    );

    const allData: SiteOverviewRow[] = customers
      .map((c) => ({
        customerId: c.id,
        companyName: c.companyName,
        city: c.city,
        category: c.category.name,
        tickets: buildSummary(
          rows
            .filter((r) => r.key === c.id)
            .map((r) => ({ status: r.status, _count: r._count })),
        ),
      }))
      .sort(
        (a, b) =>
          b.tickets.total - a.tickets.total ||
          a.companyName.localeCompare(b.companyName),
      );

    const total = allData.length;
    const data = allData.slice(
      (opts.page - 1) * opts.limit,
      opts.page * opts.limit,
    );

    const statusTotals = await prisma.ticket.groupBy({
      by: ["status"],
      where: {
        createdAt: { gte: from, lte: to },
        ...ticketBranchExtra(opts.branchFilter ?? {}),
        customer: where,
      },
      _count: { _all: true },
    });
    const totals = buildSummary(
      statusTotals.map((r) => ({
        status: r.status,
        _count: r._count._all,
      })),
    );

    return { data, totals, total };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  CUSTOMER DETAIL
  // ═══════════════════════════════════════════════════════════════════════════

  async getCustomerDetail(
    customerId: string,
    from: Date,
    to: Date,
    branchFilter: BranchFilter = {},
  ): Promise<CustomerDetailReport | null> {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        companyName: true,
        city: true,
        isActive: true,
        category: { select: { name: true } },
      },
    });
    if (!customer) return null;

    const tWhere = ticketWhere(from, to, {
      customerId,
      ...ticketBranchExtra(branchFilter),
    });

    const [statusRows, recentTickets, catRows, techRows] = await Promise.all([
      groupTicketsByStatus(tWhere, "customerId"),
      prisma.ticket.findMany({
        where: tWhere,
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          ticketNo: true,
          issueBrief: true,
          status: true,
          priority: true,
          createdAt: true,
          closedAt: true,
          customer: { select: { companyName: true } },
          productCategory: { select: { name: true } },
        },
      }),
      prisma.ticket.groupBy({
        by: ["productCategoryId", "status"] as any,
        where: tWhere,
        _count: { _all: true },
        orderBy: [],
      }),
      prisma.$queryRaw<
        { technicianId: string; status: string; cnt: number | bigint }[]
      >`
        SELECT assignee_id AS "technicianId", status, COUNT(*)::int AS cnt
        FROM (
          SELECT ta."technicianId" AS assignee_id, t.id AS ticket_id, t.status
          FROM tickets t
          INNER JOIN ticket_assignments ta ON ta."ticketId" = t.id
          WHERE t."customerId" = ${customerId}
            AND t."createdAt" >= ${from}
            AND t."createdAt" <= ${to}
            AND ta."technicianId" IS NOT NULL
            ${sqlTicketBranchAliased(branchFilter, "t")}
          UNION
          SELECT t."technicianId" AS assignee_id, t.id AS ticket_id, t.status
          FROM tickets t
          WHERE t."customerId" = ${customerId}
            AND t."createdAt" >= ${from}
            AND t."createdAt" <= ${to}
            AND t."technicianId" IS NOT NULL
            ${sqlTicketBranchAliased(branchFilter, "t")}
        ) attributed
        GROUP BY assignee_id, status
      `,
    ]);

    // Category breakdown
    const catIds = [
      ...new Set(
        (catRows as any[]).map((r: any) => r.productCategoryId as string),
      ),
    ];
    const catNames = await prisma.productCategory.findMany({
      where: { id: { in: catIds } },
      select: { id: true, name: true },
    });
    const catNameMap = new Map(catNames.map((c) => [c.id, c.name]));
    const catAgg = new Map<string, { total: number; done: number }>();
    for (const r of catRows as any[]) {
      const id = r.productCategoryId as string;
      if (!catAgg.has(id)) catAgg.set(id, { total: 0, done: 0 });
      const e = catAgg.get(id)!;
      e.total += r._count._all as number;
      if (r.status === "DONE") e.done += r._count._all as number;
    }
    const ticketsByCategory = [...catAgg.entries()]
      .map(([id, v]) => ({
        category: catNameMap.get(id) ?? id,
        total: v.total,
        done: v.done,
      }))
      .sort((a, b) => b.total - a.total);

    // Technician breakdown
    const techIds = [
      ...new Set(
        techRows.map((r) => r.technicianId).filter(Boolean),
      ),
    ];
    const techNames = await prisma.technician.findMany({
      where: { id: { in: techIds } },
      select: { id: true, fullName: true, techId: true },
    });
    const techNameMap = new Map(techNames.map((t) => [t.id, t]));
    const techAgg = new Map<string, { total: number; done: number }>();
    for (const r of techRows) {
      const id = r.technicianId;
      if (!id) continue;
      if (!techAgg.has(id)) techAgg.set(id, { total: 0, done: 0 });
      const e = techAgg.get(id)!;
      const cnt = Number(r.cnt);
      e.total += cnt;
      if (r.status === "DONE") e.done += cnt;
    }
    const technicianBreakdown = [...techAgg.entries()]
      .map(([id, v]) => {
        const t = techNameMap.get(id);
        return {
          technicianId: id,
          fullName: t?.fullName ?? "Unknown",
          techId: t?.techId ?? "",
          total: v.total,
          done: v.done,
          completionRate:
            v.total > 0 ? Math.round((v.done / v.total) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    const myRows = statusRows
      .filter((r) => r.key === customerId)
      .map((r) => ({ status: r.status, _count: r._count }));
    const recentMapped: RecentTicketRow[] = recentTickets.map((t) => ({
      id: t.id,
      ticketNo: t.ticketNo,
      issueBrief: t.issueBrief,
      status: t.status,
      priority: t.priority,
      customerName: t.customer.companyName,
      productCategory: t.productCategory.name,
      createdAt: t.createdAt,
      closedAt: t.closedAt,
    }));

    return {
      customerId: customer.id,
      companyName: customer.companyName,
      city: customer.city,
      category: customer.category.name,
      isActive: customer.isActive,
      period: { from, to },
      tickets: { ...buildSummary(myRows), recentTickets: recentMapped },
      ticketsByCategory,
      technicianBreakdown,
    };
  }
}

export default new ReportsRepository();
