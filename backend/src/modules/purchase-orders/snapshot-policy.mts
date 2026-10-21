type SellerSnapshotFields = {
  sellerCompanyName: string | null;
  sellerGstin: string | null;
};

type SnapshotRefreshOptions = {
  branchChanged: boolean;
  registrationChanged: boolean;
  gstEnabled: boolean;
};

/** Refresh the immutable seller snapshot when its identity or active GSTIN is missing. */
export function shouldRefreshPurchaseOrderSellerSnapshot(
  snapshot: SellerSnapshotFields,
  options: SnapshotRefreshOptions,
): boolean {
  return (
    options.branchChanged ||
    options.registrationChanged ||
    !snapshot.sellerCompanyName?.trim() ||
    (options.gstEnabled && !snapshot.sellerGstin?.trim())
  );
}
