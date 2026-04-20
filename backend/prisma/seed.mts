import { PrismaClient, Role, SuperAdminLevel } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import Brcypt from "../src/lib/brcypt.mjs";
import dotenv from "dotenv";

const envFile = `.env.${process.env.NODE_ENV || "development"}`;
dotenv.config({ path: envFile });

const getRequiredEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required to run the seed.`);
  return value;
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: getRequiredEnv("DATABASE_URL"),
  }),
});

async function main() {
  console.log("🌱 Seeding started...\n");

  // ── 1. Customer Categories ─────────────────────────────
  console.log("Seeding Customer Categories...");

  const customerTypes = [
    "AMC Customer",
    "Commercial Customer",
    "Corporate Customer",
    "Domestic Customer",
    "Industrial Customer",
    "New Customer",
    "Old Customer",
    "One Time Customer",
    "Residential Customer",
    "Service Customer",
  ];

  let prefixCounter = 1;

  for (const name of customerTypes) {
    const prefix =
      name.split(" ")[0].substring(0, 3).toUpperCase() +
      String(prefixCounter).padStart(2, "0");

    const result = await prisma.customerCategory.upsert({
      where: { name },
      update: {},
      create: {
        name,
        prefix,
        isDefault: true,
      },
    });

    console.log(`  OK  ${result.name} [${result.prefix}]`);
    prefixCounter++;
  }

  // ── 2. Super Admin Users ─────────────────────────────
  console.log("\nSeeding Super Admins...");

  const superAdmins = [
    {
      name: "Super Admin 1",
      email: getRequiredEnv("SA_L1_EMAIL"),
      phone: getRequiredEnv("SA_L1_PHONE"),
      password: getRequiredEnv("SA_L1_PASSWORD"),
      superAdminLevel: SuperAdminLevel.LEVEL_1,
    },
    {
      name: "Super Admin 2",
      email: getRequiredEnv("SA_L2_EMAIL"),
      phone: getRequiredEnv("SA_L2_PHONE"),
      password: getRequiredEnv("SA_L2_PASSWORD"),
      superAdminLevel: SuperAdminLevel.LEVEL_2,
    },
  ];

  for (const admin of superAdmins) {
    const passwordHash = await Brcypt.hashPassword(admin.password);

    const user = await prisma.user.upsert({
      where: { email: admin.email },
      update: {
        name: admin.name,
        superAdminLevel: admin.superAdminLevel,
      },
      create: {
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        passwordHash,
        role: Role.SUPER_ADMIN,
        superAdminLevel: admin.superAdminLevel,
        isActive: true,
        isSystemAdmin: true,
      },
    });

    console.log(`  OK  ${user.name} (${user.superAdminLevel}) — ${user.email}`);
  }

  console.log("\n✅ Seed complete.");
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
