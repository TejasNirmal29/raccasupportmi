export type QuotationBranchAddress = {
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
} | null | undefined;

export function applyQuotationBranchAddress<T extends Record<string, unknown>>(
  settings: T,
  branch: QuotationBranchAddress,
): T | (T & Record<string, string>) {
  if (!branch) return settings;

  return {
    ...settings,
    address: branch.address ?? "",
    city: branch.city ?? "",
    pincode: branch.pincode ?? "",
    addressState: branch.state ?? "",
  };
}
