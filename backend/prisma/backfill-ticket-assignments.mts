import { PrismaClient } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import dotenv from "dotenv";

const envFile = `.env.${process.env.NODE_ENV || "development"}`;
dotenv.config({ path: envFile });

const getRequiredEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required`);
  return value;
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: getRequiredEnv("DATABASE_URL"),
  }),
});

async function verifyCounts(label: string): Promise<void> {
  const [legacyCount, assignmentDistinct] = await Promise.all([
    prisma.ticket.count({
      where: { technicianId: { not: null } },
    }),
    prisma.ticketAssignment.findMany({
      distinct: ["ticketId"],
      select: { ticketId: true },
    }),
  ]);

  console.log(
    `[${label}] legacy tickets with technicianId: ${legacyCount}`,
  );
  console.log(
    `[${label}] distinct tickets in ticketAssignments: ${assignmentDistinct.length}`,
  );
}

async function backfill(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");

  console.log(`Starting ticket assignment backfill (dryRun=${dryRun})`);
  await verifyCounts("before");

  const tickets = await prisma.ticket.findMany({
    where: { technicianId: { not: null } },
    select: { id: true, technicianId: true, assignedById: true },
  });

  if (!tickets.length) {
    console.log("No legacy ticket rows found. Nothing to backfill.");
    await verifyCounts("after");
    return;
  }

  console.log(`Found ${tickets.length} ticket(s) with legacy technician_id`);

  if (dryRun) {
    console.log("Dry run enabled. Skipping writes.");
    return;
  }

  for (const ticket of tickets) {
    if (!ticket.technicianId) continue;

    await prisma.ticketAssignment.upsert({
      where: {
        ticketId_technicianId: {
          ticketId: ticket.id,
          technicianId: ticket.technicianId,
        },
      },
      update: {},
      create: {
        ticketId: ticket.id,
        technicianId: ticket.technicianId,
        assignedById: ticket.assignedById,
      },
    });
  }

  console.log("Backfill complete.");
  await verifyCounts("after");
}

backfill()
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
