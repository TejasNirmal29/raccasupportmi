import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import type { Prisma } from "@prisma/client.ts";
import {
  actorHasBranchAccess,
  buildListBranchFilter,
  type BranchFilter,
} from "@/lib/branch-scope-pure.mts";

export type { BranchFilter } from "@/lib/branch-scope-pure.mts";
export { actorHasBranchAccess, buildListBranchFilter } from "@/lib/branch-scope-pure.mts";

export type HomeBranchFilter =
  | { homeBranchId: string }
  | { homeBranchId: { in: string[] } }
  | Record<string, never>;

export type BranchActor = Pick<
  JWTPayload,
  "id" | "role" | "isSystemAdmin"
> & { canViewAllBranches?: boolean };

export async function canViewAllBranches(actor: BranchActor): Promise<boolean> {
  if (actor.isSystemAdmin) return true;
  if (actor.role === "SUPER_ADMIN") {
    const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: { canViewAllBranches: true, isSystemAdmin: true },
    });
    return Boolean(user?.canViewAllBranches || user?.isSystemAdmin);
  }
  if (actor.role === "TECHNICIAN") {
    const tech = await prisma.technician.findUnique({
      where: { id: actor.id },
      select: { canViewAllBranches: true },
    });
    return Boolean(tech?.canViewAllBranches);
  }
  return false;
}

export async function assertBranchExists(
  branchId: string,
  options: { requireActive?: boolean } = {},
) {
  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      ...(options.requireActive !== false ? { isActive: true } : {}),
    },
    select: {
      id: true,
      name: true,
      code: true,
      isDefault: true,
      isActive: true,
    },
  });
  if (!branch) throw new AppError("Branch not found", 404);
  return branch;
}

export async function getUserBranchIds(userId: string): Promise<string[]> {
  const rows = await prisma.userBranch.findMany({
    where: { userId },
    select: { branchId: true },
  });
  return rows.map((r) => r.branchId);
}

export async function getTechnicianBranchIds(
  technicianId: string,
): Promise<string[]> {
  const rows = await prisma.technicianBranch.findMany({
    where: { technicianId },
    select: { branchId: true },
  });
  return rows.map((r) => r.branchId);
}

export async function getActorBranchIds(actor: BranchActor): Promise<string[]> {
  if (actor.role === "TECHNICIAN") {
    return getTechnicianBranchIds(actor.id);
  }
  return getUserBranchIds(actor.id);
}

export async function getUserPrimaryBranchId(
  userId: string,
): Promise<string | null> {
  const primary = await prisma.userBranch.findFirst({
    where: { userId, isPrimary: true },
    select: { branchId: true },
  });
  if (primary) return primary.branchId;
  const any = await prisma.userBranch.findFirst({
    where: { userId },
    select: { branchId: true },
  });
  return any?.branchId ?? null;
}

export async function getTechnicianPrimaryBranchId(
  technicianId: string,
): Promise<string | null> {
  const primary = await prisma.technicianBranch.findFirst({
    where: { technicianId, isPrimary: true },
    select: { branchId: true },
  });
  if (primary) return primary.branchId;
  const any = await prisma.technicianBranch.findFirst({
    where: { technicianId },
    select: { branchId: true },
  });
  return any?.branchId ?? null;
}

export async function getActorPrimaryBranchId(
  actor: BranchActor,
): Promise<string | null> {
  if (actor.role === "TECHNICIAN") {
    return getTechnicianPrimaryBranchId(actor.id);
  }
  return getUserPrimaryBranchId(actor.id);
}

export async function assertUserCanAccessBranch(
  actor: BranchActor,
  branchId: string,
) {
  await assertBranchExists(branchId);
  if (await canViewAllBranches(actor)) return;
  const ids = await getActorBranchIds(actor);
  if (!actorHasBranchAccess(false, ids, branchId)) {
    throw new AppError("You do not have access to this branch", 403);
  }
}

/**
 * Resolve list filter from query `branchId`.
 * - concrete id → that branch (after access check)
 * - omit / "all" → all branches if view-all; else membership set
 */
export async function resolveBranchFilter(
  actor: BranchActor,
  branchIdQuery?: string | null,
): Promise<BranchFilter> {
  const viewAll = await canViewAllBranches(actor);
  const raw = branchIdQuery?.trim();

  if (raw && raw !== "all") {
    await assertUserCanAccessBranch(actor, raw);
    return { branchId: raw };
  }

  const ids = viewAll ? [] : await getActorBranchIds(actor);
  return buildListBranchFilter(viewAll, ids, branchIdQuery);
}

export async function resolveHomeBranchFilter(
  actor: BranchActor,
  branchIdQuery?: string | null,
): Promise<HomeBranchFilter> {
  const filter = await resolveBranchFilter(actor, branchIdQuery);
  if ("branchId" in filter && typeof filter.branchId === "string") {
    return { homeBranchId: filter.branchId };
  }
  if ("branchId" in filter && typeof filter.branchId === "object") {
    return { homeBranchId: { in: filter.branchId.in } };
  }
  return {};
}

export async function getDefaultBranchId(): Promise<string> {
  const branch = await prisma.branch.findFirst({
    where: { isDefault: true, isActive: true },
    select: { id: true },
  });
  if (branch) return branch.id;
  const any = await prisma.branch.findFirst({
    where: { isActive: true },
    select: { id: true },
  });
  if (!any) throw new AppError("No active branch configured", 400);
  return any.id;
}

/** Resolve concrete branch for creates (never "all"). */
export async function resolveCreateBranchId(
  actor: BranchActor,
  branchId?: string | null,
): Promise<string> {
  const raw = branchId?.trim();
  if (raw && raw !== "all") {
    await assertUserCanAccessBranch(actor, raw);
    return raw;
  }
  const primary = await getActorPrimaryBranchId(actor);
  if (primary) {
    await assertUserCanAccessBranch(actor, primary);
    return primary;
  }
  const fallback = await getDefaultBranchId();
  await assertUserCanAccessBranch(actor, fallback);
  return fallback;
}

/**
 * Resolve an active customer for create/link flows.
 * Enforces home-branch access when the customer is assigned to a branch.
 */
export async function assertActorCanAccessCustomer(
  actor: BranchActor,
  customerId: string,
  options: { requireActive?: boolean } = {},
): Promise<{ id: string; homeBranchId: string | null; companyName: string }> {
  const customer = await prisma.customer.findFirst({
    where: {
      id: customerId,
      ...(options.requireActive !== false ? { isActive: true } : {}),
    },
    select: { id: true, homeBranchId: true, companyName: true },
  });
  if (!customer) throw new AppError("Customer not found or inactive", 404);
  if (customer.homeBranchId) {
    await assertUserCanAccessBranch(actor, customer.homeBranchId);
  } else if (!(await canViewAllBranches(actor))) {
    throw new AppError(
      "Customer has no home branch; only company-wide users can access it",
      403,
    );
  }
  return customer;
}

export async function ensureUserPrimaryBranch(
  userId: string,
  branchIds: string[],
  primaryBranchId?: string | null,
  txClient?: Prisma.TransactionClient,
) {
  if (!branchIds.length) {
    throw new AppError("At least one branch is required", 400);
  }
  for (const id of branchIds) {
    await assertBranchExists(id);
  }
  const primary =
    primaryBranchId && branchIds.includes(primaryBranchId)
      ? primaryBranchId
      : branchIds[0]!;

  const run = async (tx: Prisma.TransactionClient) => {
    await tx.userBranch.deleteMany({ where: { userId } });
    await tx.userBranch.createMany({
      data: branchIds.map((branchId) => ({
        userId,
        branchId,
        isPrimary: branchId === primary,
      })),
    });
  };

  if (txClient) {
    await run(txClient);
    return;
  }
  await prisma.$transaction(run);
}

export async function ensureTechnicianPrimaryBranch(
  technicianId: string,
  branchIds: string[],
  primaryBranchId?: string | null,
  txClient?: Prisma.TransactionClient,
) {
  if (!branchIds.length) {
    throw new AppError("At least one branch is required", 400);
  }
  for (const id of branchIds) {
    await assertBranchExists(id);
  }
  const primary =
    primaryBranchId && branchIds.includes(primaryBranchId)
      ? primaryBranchId
      : branchIds[0]!;

  const run = async (tx: Prisma.TransactionClient) => {
    await tx.technicianBranch.deleteMany({ where: { technicianId } });
    await tx.technicianBranch.createMany({
      data: branchIds.map((branchId) => ({
        technicianId,
        branchId,
        isPrimary: branchId === primary,
      })),
    });
  };

  if (txClient) {
    await run(txClient);
    return;
  }
  await prisma.$transaction(run);
}
