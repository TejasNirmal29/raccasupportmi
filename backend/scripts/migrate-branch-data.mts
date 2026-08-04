/**
 * Optional post-migration data shift:
 * - Seed extra branches from distinct technician/customer cities
 * - Merge memberships / set homeBranchId / remap fact branchId by city when possible
 *
 * Usage:
 *   dotenv -e .env.development -- tsx scripts/migrate-branch-data.mts
 *   dotenv -e .env.development -- tsx scripts/migrate-branch-data.mts --dry-run
 */
import { prisma } from "../src/lib/prisma.mts";

const dryRun = process.argv.includes("--dry-run");

function normalizeCity(city: string | null | undefined): string | null {
  const t = city?.trim();
  if (!t) return null;
  return t.replace(/\s+/g, " ");
}

function codeFromCity(city: string): string {
  const base = city
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 10);
  return base.length >= 2 ? base : `C${base.padEnd(1, "X")}`;
}

async function main() {
  const defaultBranch = await prisma.branch.findFirst({
    where: { isDefault: true },
  });
  if (!defaultBranch) {
    throw new Error("No default branch found. Run prisma migrate deploy first.");
  }

  const [techCities, customerCities] = await Promise.all([
    prisma.technician.findMany({ select: { city: true }, distinct: ["city"] }),
    prisma.customer.findMany({ select: { city: true }, distinct: ["city"] }),
  ]);

  const cities = new Set<string>();
  for (const row of [...techCities, ...customerCities]) {
    const c = normalizeCity(row.city);
    if (c) cities.add(c);
  }

  console.log(`Default branch: ${defaultBranch.name} (${defaultBranch.id})`);
  console.log(`Distinct cities: ${cities.size}`);
  console.log(dryRun ? "DRY RUN — no writes" : "APPLYING writes");

  const cityToBranchId = new Map<string, string>();
  cityToBranchId.set("__DEFAULT__", defaultBranch.id);

  for (const city of cities) {
    const existing = await prisma.branch.findFirst({
      where: {
        OR: [
          { city: { equals: city, mode: "insensitive" } },
          { name: { equals: city, mode: "insensitive" } },
        ],
      },
    });
    if (existing) {
      cityToBranchId.set(city.toLowerCase(), existing.id);
      continue;
    }
    let code = codeFromCity(city);
    const clash = await prisma.branch.findUnique({ where: { code } });
    if (clash) code = `${code}${Math.floor(Math.random() * 90 + 10)}`.slice(0, 12);

    if (dryRun) {
      console.log(`[dry] would create branch ${city} code=${code}`);
      cityToBranchId.set(city.toLowerCase(), `dry_${code}`);
      continue;
    }
    const created = await prisma.branch.create({
      data: { name: city, code, city, isActive: true, isDefault: false },
    });
    cityToBranchId.set(city.toLowerCase(), created.id);
    console.log(`Created branch ${created.name} (${created.code})`);
  }

  const resolveCityBranch = (cityRaw: string | null | undefined) => {
    const city = normalizeCity(cityRaw);
    if (city) {
      const id = cityToBranchId.get(city.toLowerCase());
      if (id && !id.startsWith("dry_")) return id;
    }
    return defaultBranch.id;
  };

  if (dryRun) {
    const [techCount, custCount, ticketOnMain, quoteOnMain] = await Promise.all([
      prisma.technician.count(),
      prisma.customer.count(),
      prisma.ticket.count({ where: { branchId: defaultBranch.id } }),
      prisma.quotation.count({ where: { branchId: defaultBranch.id } }),
    ]);
    console.log("Dry-run plan:");
    console.log({
      plannedCityBranches: cities.size,
      techniciansToRemap: techCount,
      customersHomeBranch: custCount,
      ticketsCurrentlyOnMain: ticketOnMain,
      quotationsCurrentlyOnMain: quoteOnMain,
      note: "Facts remap only when customer/tech city maps to a non-Main branch",
    });
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      // Technicians: merge city branch as primary; keep existing other memberships
      const technicians = await tx.technician.findMany({
        select: { id: true, city: true },
      });
      for (const tech of technicians) {
        const cityBranchId = resolveCityBranch(tech.city);
        const existing = await tx.technicianBranch.findMany({
          where: { technicianId: tech.id },
        });
        const existingIds = new Set(existing.map((e) => e.branchId));

        if (!existingIds.has(cityBranchId)) {
          await tx.technicianBranch.create({
            data: {
              technicianId: tech.id,
              branchId: cityBranchId,
              isPrimary: false,
            },
          });
        }

        await tx.technicianBranch.updateMany({
          where: { technicianId: tech.id },
          data: { isPrimary: false },
        });
        await tx.technicianBranch.update({
          where: {
            technicianId_branchId: {
              technicianId: tech.id,
              branchId: cityBranchId,
            },
          },
          data: { isPrimary: true },
        });
      }

      // Customers homeBranchId from city
      const customers = await tx.customer.findMany({
        select: { id: true, city: true },
      });
      for (const customer of customers) {
        const homeBranchId = resolveCityBranch(customer.city);
        await tx.customer.update({
          where: { id: customer.id },
          data: { homeBranchId },
        });
      }

      // Ensure every user has at least Main membership (merge, don't wipe)
      const users = await tx.user.findMany({
        select: { id: true, isSystemAdmin: true },
      });
      for (const user of users) {
        const existing = await tx.userBranch.findMany({
          where: { userId: user.id },
        });
        if (!existing.length) {
          await tx.userBranch.create({
            data: {
              userId: user.id,
              branchId: defaultBranch.id,
              isPrimary: true,
            },
          });
        }
        if (user.isSystemAdmin) {
          await tx.user.update({
            where: { id: user.id },
            data: { canViewAllBranches: true },
          });
        }
      }

      // Remap fact rows: tickets by technician city, else customer home city
      const tickets = await tx.ticket.findMany({
        select: {
          id: true,
          branchId: true,
          technician: { select: { city: true } },
          customer: { select: { city: true, homeBranchId: true } },
        },
      });
      for (const ticket of tickets) {
        const mapped =
          (ticket.technician?.city &&
            resolveCityBranch(ticket.technician.city)) ||
          ticket.customer?.homeBranchId ||
          resolveCityBranch(ticket.customer?.city);
        if (mapped && mapped !== ticket.branchId) {
          await tx.ticket.update({
            where: { id: ticket.id },
            data: { branchId: mapped },
          });
        }
      }

      const quotations = await tx.quotation.findMany({
        select: {
          id: true,
          branchId: true,
          customer: { select: { city: true, homeBranchId: true } },
        },
      });
      for (const q of quotations) {
        const mapped =
          q.customer?.homeBranchId || resolveCityBranch(q.customer?.city);
        if (mapped && mapped !== q.branchId) {
          await tx.quotation.update({
            where: { id: q.id },
            data: { branchId: mapped },
          });
        }
      }

      const expenses = await tx.expenseReport.findMany({
        select: {
          id: true,
          branchId: true,
          technician: { select: { city: true } },
        },
      });
      for (const e of expenses) {
        const mapped = resolveCityBranch(e.technician?.city);
        if (mapped && mapped !== e.branchId) {
          await tx.expenseReport.update({
            where: { id: e.id },
            data: { branchId: mapped },
          });
        }
      }

      const clocks = await tx.clockLog.findMany({
        select: {
          id: true,
          branchId: true,
          technician: { select: { city: true } },
        },
      });
      for (const c of clocks) {
        const mapped = resolveCityBranch(c.technician?.city);
        if (mapped && mapped !== c.branchId) {
          await tx.clockLog.update({
            where: { id: c.id },
            data: { branchId: mapped },
          });
        }
      }
    },
    { timeout: 120_000 },
  );

  const [tNull, qNull, eNull, cNull, ub, tb, branches] =
    await Promise.all([
      prisma.$queryRawUnsafe<[{ c: bigint }]>(
        `SELECT COUNT(*)::bigint AS c FROM tickets WHERE "branchId" IS NULL`,
      ).then((r) => Number(r[0]?.c ?? 0)),
      prisma.$queryRawUnsafe<[{ c: bigint }]>(
        `SELECT COUNT(*)::bigint AS c FROM quotations WHERE "branchId" IS NULL`,
      ).then((r) => Number(r[0]?.c ?? 0)),
      prisma.$queryRawUnsafe<[{ c: bigint }]>(
        `SELECT COUNT(*)::bigint AS c FROM expense_reports WHERE "branchId" IS NULL`,
      ).then((r) => Number(r[0]?.c ?? 0)),
      prisma.$queryRawUnsafe<[{ c: bigint }]>(
        `SELECT COUNT(*)::bigint AS c FROM clock_logs WHERE "branchId" IS NULL`,
      ).then((r) => Number(r[0]?.c ?? 0)),
      prisma.userBranch.count(),
      prisma.technicianBranch.count(),
      prisma.branch.count(),
    ]);

  console.log("Verification:");
  console.log({
    nullTickets: tNull,
    nullQuotations: qNull,
    nullExpenses: eNull,
    nullClockLogs: cNull,
    userBranches: ub,
    technicianBranches: tb,
    branches,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
