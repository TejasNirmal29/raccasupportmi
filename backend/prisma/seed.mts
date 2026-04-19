import { PrismaClient, Role, SuperAdminLevel } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import Brcypt from "../src/lib/brcypt.mjs";
import dotenv from "dotenv";

const envFile = `.env.${process.env.NODE_ENV || "development"}`;
dotenv.config({ path: envFile });

// ─── SAFETY GUARD ─────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === "production") {
  throw new Error("❌ Seeding is disabled in production environment");
}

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

// ─── ONLY 2 SUPER ADMINS ─────────────────────────────────────────────────────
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

// ─── MAIN ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("🚀 Seeding Super Admin Users...\n");

  for (const admin of superAdmins) {
    const passwordHash = await Brcypt.hashPassword(admin.password);

    const user = await prisma.user.upsert({
      where: { email: admin.email },
      update: {
        name: admin.name,
        phone: admin.phone,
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

    console.log(
      `✅ ${user.name} (${user.superAdminLevel}) → ${user.email} [id: ${user.id}]`,
    );
  }

  console.log("\n🎉 Seed completed successfully.");
}

// ─── EXECUTION ────────────────────────────────────────────────────────────────
main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
