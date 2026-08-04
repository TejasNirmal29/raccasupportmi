/**
 * Seed org-chart departments, roles, and permission matrix.
 *
 * Usage:
 *   dotenv -e .env.development -- tsx scripts/seed-org-chart.mts
 *   npm run seed:org-chart
 */
import { prisma } from "../src/lib/prisma.mts";
import {
  CHART_DEPARTMENTS,
  CHART_ORG_ROLES,
  CHART_ROLE_GRANTS,
  ALL_MODULES,
} from "../src/lib/module-permissions.mts";
import type { AppModule } from "@prisma/client.ts";

async function main() {
  console.log("Seeding departments…");
  for (const dept of CHART_DEPARTMENTS) {
    await prisma.department.upsert({
      where: { code: dept.code },
      create: { name: dept.name, code: dept.code, isActive: true },
      update: { name: dept.name, isActive: true },
    });
    console.log(`  ✓ ${dept.code}`);
  }

  console.log("Seeding org roles + permissions…");
  for (const roleDef of CHART_ORG_ROLES) {
    const role = await prisma.orgRole.upsert({
      where: { code: roleDef.code },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        audience: roleDef.audience,
        isSystem: roleDef.isSystem,
        isActive: true,
      },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        audience: roleDef.audience,
        isSystem: roleDef.isSystem,
        isActive: true,
      },
    });

    const grants = CHART_ROLE_GRANTS[roleDef.code] ?? {};
    let granted = 0;

    for (const module of ALL_MODULES) {
      const g = grants[module as AppModule];
      const data = {
        canView: g?.canView ?? false,
        canCreate: g?.canCreate ?? false,
        canEdit: g?.canEdit ?? false,
        canApprove: g?.canApprove ?? false,
        // Chart red rule — never seed delete onto org roles
        canDelete: false,
      };
      if (data.canView || data.canCreate || data.canEdit || data.canApprove) {
        granted += 1;
      }

      await prisma.orgRolePermission.upsert({
        where: {
          roleId_module: { roleId: role.id, module: module as AppModule },
        },
        create: {
          roleId: role.id,
          module: module as AppModule,
          ...data,
        },
        update: data,
      });
    }

    console.log(`  ✓ ${roleDef.code} (${granted} modules) — ${roleDef.description}`);
  }

  console.log("Org chart seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
