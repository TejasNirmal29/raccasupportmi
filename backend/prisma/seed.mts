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
// JOB TYPES
// ─────────────────────────────────────────────
type JobTypeSeed = { name: string; isOther?: boolean; isDefault?: boolean };
const jobTypes: JobTypeSeed[] = [
  { name: "In Warranty", isDefault: true },
  { name: "Facility Management Service", isDefault: true },
  { name: "Upgrade", isDefault: true },
  { name: "New Installation", isDefault: true },
  { name: "New Service", isDefault: true },
  { name: "Rental", isDefault: true },
  { name: "Other", isOther: true, isDefault: false },
];

// ─────────────────────────────────────────────
// ISSUE TYPES
// Every list explicitly ends with { name: "Other Issue", isOther: true }
// ─────────────────────────────────────────────
type IssueSeed = {
  name: string;
  isDefault?: boolean;
  isOther?: boolean;
};

const issueTypesMap: Record<string, IssueSeed[]> = {
  "Hard Disk": [
    { name: "Hard Disk Problem (In Warranty PC)", isDefault: true },
    { name: "Hard Disk Not Detected in CPU" },
    { name: "Data Backup Issue" },
    { name: "Other Issue", isOther: true },
  ],

  RAM: [
    { name: "RAM Installation", isDefault: true },
    { name: "Ram Issue" },
    { name: "Other Issue", isOther: true },
  ],

  PC: [
    { name: "PC Working Slow", isDefault: true },
    { name: "PC Power Issue" },
    { name: "Data Backup Issue" },
    { name: "PC Access Issue" },
    { name: "PC Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Printer: [
    { name: "Printer Installation", isDefault: true },
    { name: "Printer Ink Issue" },
    { name: "Printer Driver Issue" },
    { name: "Printer Working Slow" },
    { name: "Print Issue" },
    { name: "Printer Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Tally: [
    { name: "Tally Not Accessable", isDefault: true },
    { name: "Tally Server Issue" },
    { name: "Tally Installation" },
    { name: "Other Issue", isOther: true },
  ],

  Firewall: [
    { name: "Firewall VPN Creation", isDefault: true },
    { name: "Firewall Configuration" },
    { name: "Other Issue", isOther: true },
  ],

  Website: [
    { name: "Website Issue", isDefault: true },
    { name: "Other Issue", isOther: true },
  ],

  Desktop: [
    { name: "Setup", isDefault: true },
    { name: "SMPS Issue" },
    { name: "OS Issue" },
    { name: "Internet Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Server: [
    { name: "Server Booting Issue", isDefault: true },
    { name: "Server Display Issue" },
    { name: "AC Not Working in Server Room" },
    { name: "Server Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Laptop: [
    { name: "Laptop Working Slow", isDefault: true },
    { name: "OS Issue" },
    { name: "OS Formatting" },
    { name: "Internet Issue" },
    { name: "Data Backup Issue" },
    { name: "Laptop Access Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Autocad: [
    { name: "Autocad Installation", isDefault: true },
    { name: "Other Issue", isOther: true },
  ],

  "LAN Network": [
    { name: "Lan Cable Laying", isDefault: true },
    { name: "Network Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Storage: [
    { name: "NAS Storage Issue", isDefault: true },
    { name: "Other Issue", isOther: true },
  ],

  CCTV: [
    { name: "New Camera Installation", isDefault: true },
    { name: "Camera Angle Setting" },
    { name: "CCTV Monitor Installation" },
    { name: "Other Issue", isOther: true },
  ],

  "Access Point (Wi-Fi)": [
    { name: "Wi-Fi Installation", isDefault: true },
    { name: "Other Issue", isOther: true },
  ],

  "Access Control (Attendance Machine)": [
    { name: "Biometrics Access Control Installation", isDefault: true },
    { name: "Face Recognition Access Control Installation" },
    { name: "Access Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Mailing: [
    { name: "Create E-Mail ID & Transfer Data", isDefault: true },
    { name: "Netcore Services Issue" },
    { name: "Microsoft 0365 Services Issue" },
    { name: "Other Issue", isOther: true },
  ],

  SAP: [
    { name: "Unable to Login SAP", isDefault: true },
    { name: "Other Issue", isOther: true },
  ],

  Rental: [
    { name: "Laptop Issue", isDefault: true },
    { name: "Desktop Issue" },
    { name: "Scanner Issue" },
    { name: "Server Issue" },
    { name: "Storage Issue" },
    { name: "Other Issue", isOther: true },
  ],

  Other: [{ name: "Other Issue", isOther: true }],
};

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
  let categoryMap: Record<string, string> = {};
  try {
    console.log("Seeding Product Categories...");
    for (const cat of productCategories) {
      const record = await prisma.productCategory.upsert({
        where: { name: cat.name },
        update: { sortOrder: cat.sortOrder },
        create: {
          name: cat.name,
          sortOrder: cat.sortOrder,
          isDefault: cat.isDefault,
          isOther: cat.isOther,
        },
      });
      categoryMap[cat.name] = record.id;
    }
    console.log("✅ Product categories seeded");
  } catch (err) {
    console.error("❌ Product categories seed failed:", err);
  }

  // ───── JOB TYPES ─────
  try {
    console.log("Seeding Job Types...");
    let jobOrder = 1;
    for (const jt of jobTypes) {
      await prisma.jobType.upsert({
        where: { name: jt.name },
        update: { sortOrder: jobOrder },
        create: {
          name: jt.name,
          sortOrder: jobOrder,
          isDefault: jt.isDefault ?? false,
          isOther: jt.isOther ?? false,
        },
      });
      jobOrder++;
    }
    console.log("✅ Job types seeded");
  } catch (err) {
    console.error("❌ Job types seed failed:", err);
  }

  // ───── ISSUE TYPES ─────
  try {
    console.log("Seeding Issue Types...");
    for (const [categoryName, issues] of Object.entries(issueTypesMap)) {
      const categoryId = categoryMap[categoryName];
      if (!categoryId) {
        console.warn(
          `  ⚠ No category ID found for "${categoryName}" — skipping`,
        );
        continue;
      }

      let issueOrder = 1;
      for (const issue of issues) {
        // "Other Issue" always gets sortOrder 9999 regardless of position
        const order = issue.isOther ? 9999 : issueOrder++;

        await prisma.issueType.upsert({
          where: {
            name_productCategoryId: {
              name: issue.name,
              productCategoryId: categoryId,
            },
          },
          update: {},
          create: {
            name: issue.name,
            productCategoryId: categoryId,
            isDefault: issue.isDefault ?? false,
            isOther: issue.isOther ?? false,
            sortOrder: order,
          },
        });
      }

      console.log(
        `  ✓ "${categoryName}" — ${issues.length} issue types seeded`,
      );
    }
    console.log("✅ Issue types seeded");
  } catch (err) {
    console.error("❌ Issue types seed failed:", err);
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
