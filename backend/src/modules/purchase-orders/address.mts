import type { IPurchaseOrder } from "./interface.mts";

export type PurchaseOrderAddressInput = Partial<{
  billingCompanyName: string | null;
  billingContactName: string | null;
  billingPhone: string | null;
  billingAddress: string | null;
  billingCity: string | null;
  billingState: string | null;
  billingPincode: string | null;
  billingGstNumber: string | null;
  shippingSameAsBilling: boolean;
  shippingCompanyName: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPincode: string | null;
}>;

export type PurchaseOrderAddressProfile = {
  sellerCompanyName: string | null;
  sellerAddress: string | null;
  sellerCity: string | null;
  sellerState: string | null;
  sellerPincode: string | null;
  sellerGstin: string | null;
  branchPhone: string | null;
  companyGstState?: string | null;
};

export type ExistingPurchaseOrderAddress = Pick<
  IPurchaseOrder,
  | "shippingSameAsBilling"
  | "shippingCompanyName"
  | "shippingAddress"
  | "shippingCity"
  | "shippingState"
  | "shippingPincode"
>;

export function resolvePurchaseOrderAddress(
  dto: PurchaseOrderAddressInput,
  fallbackCompanyName: string | null,
) {
  const billingCompanyName = dto.billingCompanyName ?? fallbackCompanyName ?? null;
  const billingContactName = dto.billingContactName ?? null;
  const billingPhone = dto.billingPhone ?? null;
  const billingAddress = dto.billingAddress ?? null;
  const billingCity = dto.billingCity ?? null;
  const billingState = dto.billingState ?? null;
  const billingPincode = dto.billingPincode ?? null;
  const billingGstNumber = dto.billingGstNumber ?? null;
  const shippingSameAsBilling = dto.shippingSameAsBilling ?? true;

  return {
    billingCompanyName,
    billingContactName,
    billingPhone,
    billingAddress,
    billingCity,
    billingState,
    billingPincode,
    billingGstNumber,
    shippingSameAsBilling,
    shippingCompanyName: shippingSameAsBilling
      ? billingCompanyName
      : dto.shippingCompanyName ?? billingCompanyName ?? fallbackCompanyName,
    shippingContactName: shippingSameAsBilling ? billingContactName : null,
    shippingPhone: shippingSameAsBilling ? billingPhone : null,
    shippingAddress: shippingSameAsBilling
      ? billingAddress
      : dto.shippingAddress !== undefined
        ? dto.shippingAddress
        : billingAddress,
    shippingCity: shippingSameAsBilling
      ? billingCity
      : dto.shippingCity !== undefined
        ? dto.shippingCity
        : billingCity,
    shippingState: shippingSameAsBilling
      ? billingState
      : dto.shippingState !== undefined
        ? dto.shippingState
        : billingState,
    shippingPincode: shippingSameAsBilling
      ? billingPincode
      : dto.shippingPincode !== undefined
        ? dto.shippingPincode
        : billingPincode,
    shippingGstNumber: shippingSameAsBilling ? billingGstNumber : null,
  };
}

export function resolvePurchaseOrderAddressFromProfile(
  profile: PurchaseOrderAddressProfile,
  dto: PurchaseOrderAddressInput,
) {
  return resolvePurchaseOrderAddress(
    {
      ...dto,
      billingCompanyName: dto.billingCompanyName ?? profile.sellerCompanyName,
      billingContactName: dto.billingContactName ?? null,
      billingPhone: dto.billingPhone ?? profile.branchPhone,
      billingAddress: dto.billingAddress ?? profile.sellerAddress,
      billingCity: dto.billingCity ?? profile.sellerCity,
      billingState: dto.billingState ?? profile.sellerState,
      billingPincode: dto.billingPincode ?? profile.sellerPincode,
      billingGstNumber: profile.sellerGstin,
    },
    profile.sellerCompanyName,
  );
}

export function resolveBranchChangedPurchaseOrderAddress(
  profile: PurchaseOrderAddressProfile,
  dto: PurchaseOrderAddressInput,
  existing: ExistingPurchaseOrderAddress,
) {
  return resolvePurchaseOrderAddressFromProfile(profile, {
    ...dto,
    shippingSameAsBilling:
      dto.shippingSameAsBilling ?? existing.shippingSameAsBilling,
    shippingCompanyName:
      dto.shippingCompanyName ?? existing.shippingCompanyName,
    shippingAddress:
      dto.shippingAddress !== undefined
        ? dto.shippingAddress
        : existing.shippingAddress,
    shippingCity:
      dto.shippingCity !== undefined ? dto.shippingCity : existing.shippingCity,
    shippingState:
      dto.shippingState !== undefined ? dto.shippingState : existing.shippingState,
    shippingPincode:
      dto.shippingPincode !== undefined
        ? dto.shippingPincode
        : existing.shippingPincode,
  });
}
