import { Role } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { prisma } from "@/lib/prisma.mts";
import type { Prisma } from "@prisma/client.ts";

export const ticketAssignmentSelect = {
  id: true,
  ticketId: true,
  technicianId: true,
  userId: true,
  assignedById: true,
  assignedAt: true,
  technician: {
    select: { id: true, techId: true, fullName: true, email: true },
  },
  user: {
    select: { id: true, name: true, email: true, role: true },
  },
  assignedBy: { select: { id: true, name: true } },
} satisfies Prisma.TicketAssignmentSelect;

export function assignmentDisplayName(assignment: {
  technician?: { fullName: string } | null;
  user?: { name: string } | null;
}): string {
  if (assignment.user?.name) return `${assignment.user.name} (Super Admin)`;
  if (assignment.technician?.fullName) {
    return `${assignment.technician.fullName} (Technician)`;
  }
  return "Unknown";
}

export async function assertUsersAssignableToBranch(
  userIds: string[],
  branchId: string,
) {
  if (userIds.length === 0) return;
  const users = await prisma.user.findMany({
    where: {
      id: { in: userIds },
      isActive: true,
      role: Role.SUPER_ADMIN,
    },
    select: {
      id: true,
      name: true,
      isSystemAdmin: true,
      canViewAllBranches: true,
      userBranches: { select: { branchId: true } },
    },
  });
  const foundIds = new Set(users.map((u) => u.id));
  const missingIds = userIds.filter((id) => !foundIds.has(id));
  if (missingIds.length > 0) {
    throw new AppError(
      `Super Admin(s) not found or inactive: ${missingIds.join(", ")}`,
      404,
    );
  }
  const outOfBranch = users.filter((user) => {
    if (user.isSystemAdmin || user.canViewAllBranches) return false;
    return !user.userBranches.some((ub) => ub.branchId === branchId);
  });
  if (outOfBranch.length > 0) {
    throw new AppError(
      `Super Admin(s) do not have access to this ticket's branch: ${outOfBranch
        .map((u) => u.name)
        .join(", ")}`,
      403,
    );
  }
}

export type TicketAssigneeOption = {
  id: string;
  type: "TECHNICIAN" | "USER";
  name: string;
  email?: string;
  techId?: string;
  label: string;
};

export async function searchTicketAssigneeOptions(params: {
  branchId: string;
  q?: string;
  limit: number;
}): Promise<TicketAssigneeOption[]> {
  const term = params.q?.trim();
  const take = Math.min(Math.max(params.limit, 1), 500);
  const sourceLimit = Math.min(take * 2, 500);
  const nameFilter = term
    ? { contains: term, mode: "insensitive" as const }
    : undefined;

  const [techs, admins] = await Promise.all([
    prisma.technician.findMany({
      where: {
        isActive: true,
        technicianBranches: { some: { branchId: params.branchId } },
        ...(nameFilter
          ? {
              OR: [
                { fullName: nameFilter },
                { techId: nameFilter },
                { phone: { contains: term } },
                { email: nameFilter },
              ],
            }
          : {}),
      },
      select: { id: true, fullName: true, email: true, techId: true },
      orderBy: { fullName: "asc" },
      take: sourceLimit,
    }),
    prisma.user.findMany({
      where: {
        isActive: true,
        role: Role.SUPER_ADMIN,
        AND: [
          nameFilter
            ? {
                OR: [
                  { name: nameFilter },
                  { email: nameFilter },
                  { phone: { contains: term } },
                ],
              }
            : {},
          {
            OR: [
              { isSystemAdmin: true },
              { canViewAllBranches: true },
              { userBranches: { some: { branchId: params.branchId } } },
            ],
          },
        ],
      },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
      take: sourceLimit,
    }),
  ]);

  const techOpts: TicketAssigneeOption[] = techs.map((t) => ({
    id: t.id,
    type: "TECHNICIAN",
    name: t.fullName,
    email: t.email,
    techId: t.techId,
    label: t.techId
      ? `${t.fullName} (Technician · ${t.techId})`
      : `${t.fullName} (Technician)`,
  }));

  const adminOpts: TicketAssigneeOption[] = admins.map((u) => ({
    id: u.id,
    type: "USER",
    name: u.name,
    email: u.email,
    label: `${u.name} (Super Admin)`,
  }));

  return [...adminOpts, ...techOpts]
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, take);
}
