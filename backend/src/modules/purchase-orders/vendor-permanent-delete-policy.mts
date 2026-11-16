export interface VendorDeleteTarget {
  id: string;
  name: string;
}

export interface VendorDeleteDependencies {
  purchaseOrders: number;
  purchaseEnquiries: number;
  auditReferences: number;
}

export function sortVendorDeleteTargets<T extends VendorDeleteTarget>(
  targets: readonly T[],
): T[] {
  return [...targets].sort((a, b) => a.id.localeCompare(b.id));
}

export function vendorDeleteConfirmation(targets: readonly VendorDeleteTarget[]): string {
  return sortVendorDeleteTargets(targets)
    .map(({ id }) => id)
    .join(", ");
}

export function confirmationMatchesVendorIds(
  targets: readonly VendorDeleteTarget[],
  confirmation: string,
): boolean {
  return confirmation === vendorDeleteConfirmation(targets);
}

export function hasVendorDeleteDependencies(
  dependencies: VendorDeleteDependencies,
): boolean {
  return Object.values(dependencies).some((count) => count > 0);
}
