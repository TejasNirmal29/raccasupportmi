import { PrismaClient, Role, SuperAdminLevel } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import Bcrypt from "../src/lib/brcypt.mjs";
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

// ─────────────────────────────────────────────
// SUPER ADMINS
// ─────────────────────────────────────────────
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

// ─────────────────────────────────────────────
// CUSTOMER CATEGORIES
// ─────────────────────────────────────────────
const customerCategories: string[] = [
  "Govt",
  "Banking",
  "Education",
  "Medical",
  "LE & SMBs",
  "Real Estate & Infra",
  "IT-ITS Companies",
  "Other",
];

// ─────────────────────────────────────────────
// PRODUCT CATEGORIES
// ─────────────────────────────────────────────
type ProductCategorySeed = {
  name: string;
  sortOrder: number;
  isDefault: boolean;
  isOther: boolean;
};

const productCategories: ProductCategorySeed[] = [
  { name: "Hard Disk", sortOrder: 1, isDefault: true, isOther: false },
  { name: "RAM", sortOrder: 2, isDefault: true, isOther: false },
  { name: "PC", sortOrder: 3, isDefault: true, isOther: false },
  { name: "Printer", sortOrder: 4, isDefault: true, isOther: false },
  { name: "Tally", sortOrder: 5, isDefault: true, isOther: false },
  { name: "Firewall", sortOrder: 6, isDefault: true, isOther: false },
  { name: "Website", sortOrder: 7, isDefault: true, isOther: false },
  { name: "Desktop", sortOrder: 8, isDefault: true, isOther: false },
  { name: "Server", sortOrder: 9, isDefault: true, isOther: false },
  { name: "Laptop", sortOrder: 10, isDefault: true, isOther: false },
  { name: "Autocad", sortOrder: 11, isDefault: true, isOther: false },
  { name: "LAN Network", sortOrder: 12, isDefault: true, isOther: false },
  { name: "Storage", sortOrder: 13, isDefault: true, isOther: false },
  { name: "CCTV", sortOrder: 14, isDefault: true, isOther: false },
  {
    name: "Access Point (Wi-Fi)",
    sortOrder: 15,
    isDefault: true,
    isOther: false,
  },
  {
    name: "Access Control (Attendance Machine)",
    sortOrder: 16,
    isDefault: true,
    isOther: false,
  },
  { name: "Mailing", sortOrder: 17, isDefault: true, isOther: false },
  { name: "SAP", sortOrder: 18, isDefault: true, isOther: false },
  { name: "Rental", sortOrder: 19, isDefault: true, isOther: false },
  { name: "Other", sortOrder: 999, isDefault: false, isOther: true },
];

// ─────────────────────────────────────────────
// MAIN SEED
// ─────────────────────────────────────────────
async function main() {
  console.log("🚀 Seeding started...\n");

  // ───── CUSTOMER TYPES ─────
  try {
    console.log("Seeding Customer Types...");
    await prisma.customerType.createMany({
      data: [
        {
          name: "C-AMC",
          allowsProductCategory: true,
          isSystem: true,
          isActive: true,
        },
        {
          name: "NC-AMC",
          allowsProductCategory: true,
          isSystem: true,
          isActive: true,
        },
        {
          name: "FMS",
          allowsProductCategory: false,
          isSystem: true,
          isActive: true,
        },
        {
          name: "None of the Above",
          allowsProductCategory: false,
          isSystem: true,
          isActive: true,
        },
      ],
      skipDuplicates: true,
    });
    console.log("✅ Customer types seeded");
  } catch (err) {
    console.error("❌ Customer types seed failed:", err);
  }

  // ───── SUPER ADMINS ─────
  try {
    console.log("Seeding Super Admins...");
    for (const admin of superAdmins) {
      const passwordHash = await Bcrypt.hashPassword(admin.password);
      const user = await prisma.user.upsert({
        where: { email: admin.email },
        update: {},
        create: {
          name: admin.name,
          email: admin.email,
          phone: admin.phone,
          passwordHash,
          role: Role.SUPER_ADMIN,
          superAdminLevel: admin.superAdminLevel,
          isActive: true,
          isSystemAdmin: true,
          canViewAllBranches: true,
        },
      });

      const mainBranch = await prisma.branch.findFirst({
        where: {
          OR: [{ isDefault: true }, { id: "branch_main_default" }],
          isActive: true,
        },
        select: { id: true },
      });
      if (mainBranch) {
        await prisma.userBranch.upsert({
          where: {
            userId_branchId: { userId: user.id, branchId: mainBranch.id },
          },
          update: { isPrimary: true },
          create: {
            userId: user.id,
            branchId: mainBranch.id,
            isPrimary: true,
          },
        });
      }
    }
    console.log("✅ Super admins seeded");
  } catch (err) {
    console.error("❌ Super admins seed failed:", err);
  }

  // ───── CUSTOMER CATEGORIES ─────
  try {
    console.log("Seeding Customer Categories...");
    for (const name of customerCategories) {
      await prisma.customerCategory.upsert({
        where: { name },
        update: {},
        create: { name, isDefault: true },
      });
    }
    console.log("✅ Customer categories seeded");
  } catch (err) {
    console.error("❌ Customer categories seed failed:", err);
  }

  // ───── PRODUCT CATEGORIES ─────
  try {
    console.log("Seeding Product Categories...");
    for (const cat of productCategories) {
      await prisma.productCategory.upsert({
        where: { name: cat.name },
        update: { sortOrder: cat.sortOrder },
        create: {
          name: cat.name,
          sortOrder: cat.sortOrder,
          isDefault: cat.isDefault,
          isOther: cat.isOther,
        },
      });
    }
    console.log("✅ Product categories seeded");
  } catch (err) {
    console.error("❌ Product categories seed failed:", err);
  }

  console.log("\n🎉 Seeding completed (independent blocks).\n");
  console.log(
    "ℹ️  Org chart roles: run `npm run seed:org-chart` (also wired via prisma db seed).\n",
  );
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
