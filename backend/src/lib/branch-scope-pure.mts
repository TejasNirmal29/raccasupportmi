export type BranchFilter =
  | { branchId: string }
  | { branchId: { in: string[] } }
  | Record<string, never>;

/** Pure list-filter shape (no DB). */
export function buildListBranchFilter(
  viewAll: boolean,
  membershipIds: string[],
  branchIdQuery?: string | null,
): BranchFilter {
  const raw = branchIdQuery?.trim();
  if (raw && raw !== "all") {
    return { branchId: raw };
  }
  if (viewAll && (!raw || raw === "all")) {
    return {};
  }
  if (!membershipIds.length) {
    return { branchId: { in: [] } };
  }
  if (membershipIds.length === 1) return { branchId: membershipIds[0]! };
  return { branchId: { in: membershipIds } };
}

export function actorHasBranchAccess(
  viewAll: boolean,
  membershipIds: string[],
  branchId: string,
): boolean {
  return viewAll || membershipIds.includes(branchId);
}
