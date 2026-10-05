import { customerContactPhone } from "../customer/contact.mts";

export type QuotationAddressSnapshot = {
  companyName: string;
  contactName: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstNumber: string | null;
};

export type QuotationCustomerAddressSource = {
  companyName: string;
  pocName: string;
  pocPhone?: string | null;
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  gstNumber?: string | null;
};

export type QuotationAddressInput = {
  billingCompanyName?: string | null;
  billingContactName?: string | null;
  billingPhone?: string | null;
  billingAddress?: string | null;
  billingCity?: string | null;
  billingState?: string | null;
  billingPincode?: string | null;
  billingGstNumber?: string | null;
  shippingSameAsBilling?: boolean;
  shippingCompanyName?: string | null;
  shippingContactName?: string | null;
  shippingPhone?: string | null;
  shippingAddress?: string | null;
  shippingCity?: string | null;
  shippingState?: string | null;
  shippingPincode?: string | null;
  shippingGstNumber?: string | null;
};

export type ResolvedQuotationAddresses = {
  shippingSameAsBilling: boolean;
  billingCompanyName: string;
  billingContactName: string | null;
  billingPhone: string | null;
  billingAddress: string | null;
  billingCity: string | null;
  billingState: string | null;
  billingPincode: string | null;
  billingGstNumber: string | null;
  shippingCompanyName: string;
  shippingContactName: string | null;
  shippingPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPincode: string | null;
  shippingGstNumber: string | null;
};

function trimOrNull(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function pickText(
  value: string | null | undefined,
  fallback: string | null | undefined,
  requiredFallback?: string,
): string | null {
  const trimmed = value?.trim();
  if (trimmed) return trimmed;
  const fb = fallback?.trim();
  if (fb) return fb;
  return requiredFallback?.trim() || null;
}

export function customerToBillingDefaults(
  customer: QuotationCustomerAddressSource,
): QuotationAddressSnapshot {
  return {
    companyName: customer.companyName.trim(),
    contactName: trimOrNull(customer.pocName),
    phone: customerContactPhone(customer),
    address: trimOrNull(customer.address),
    city: trimOrNull(customer.city),
    state: trimOrNull(customer.state),
    pincode: trimOrNull(customer.pincode),
    gstNumber: trimOrNull(customer.gstNumber),
  };
}

export function resolveQuotationAddresses(
  input: QuotationAddressInput,
  customer: QuotationCustomerAddressSource,
): ResolvedQuotationAddresses {
  const defaults = customerToBillingDefaults(customer);
  const shippingSameAsBilling = input.shippingSameAsBilling !== false;

  const billing: QuotationAddressSnapshot = {
    companyName:
      pickText(input.billingCompanyName, defaults.companyName, customer.companyName) ??
      customer.companyName,
    contactName: pickText(input.billingContactName, defaults.contactName),
    phone: pickText(input.billingPhone, defaults.phone),
    address: pickText(input.billingAddress, defaults.address),
    city: pickText(input.billingCity, defaults.city),
    state: pickText(input.billingState, defaults.state),
    pincode: pickText(input.billingPincode, defaults.pincode),
    gstNumber: pickText(input.billingGstNumber, defaults.gstNumber),
  };

  const shipping: QuotationAddressSnapshot = shippingSameAsBilling
    ? { ...billing }
    : {
        companyName:
          pickText(input.shippingCompanyName, billing.companyName, customer.companyName) ??
          customer.companyName,
        contactName: pickText(input.shippingContactName, billing.contactName),
        phone: pickText(input.shippingPhone, billing.phone),
        address: pickText(input.shippingAddress, billing.address),
        city: pickText(input.shippingCity, billing.city),
        state: pickText(input.shippingState, billing.state),
        pincode: pickText(input.shippingPincode, billing.pincode),
        gstNumber: pickText(input.shippingGstNumber, billing.gstNumber),
      };

  return {
    shippingSameAsBilling,
    billingCompanyName: billing.companyName,
    billingContactName: billing.contactName,
    billingPhone: billing.phone,
    billingAddress: billing.address,
    billingCity: billing.city,
    billingState: billing.state,
    billingPincode: billing.pincode,
    billingGstNumber: billing.gstNumber,
    shippingCompanyName: shipping.companyName,
    shippingContactName: shipping.contactName,
    shippingPhone: shipping.phone,
    shippingAddress: shipping.address,
    shippingCity: shipping.city,
    shippingState: shipping.state,
    shippingPincode: shipping.pincode,
    shippingGstNumber: shipping.gstNumber,
  };
}

export function buildAddressLinesFromSnapshot(
  snapshot: QuotationAddressSnapshot,
): string[] {
  const lines: string[] = [snapshot.companyName];
  if (snapshot.contactName) {
    const contact = snapshot.phone
      ? `${snapshot.contactName} · ${snapshot.phone}`
      : snapshot.contactName;
    lines.push(contact);
  } else if (snapshot.phone) {
    lines.push(snapshot.phone);
  }
  if (snapshot.address) lines.push(snapshot.address);
  const locality = [snapshot.city, snapshot.pincode, snapshot.state]
    .filter((part) => part?.trim())
    .join(", ");
  if (locality) lines.push(locality);
  if (snapshot.gstNumber) lines.push(`GSTIN: ${snapshot.gstNumber}`);
  return lines;
}

export function quotationToBillingSnapshot(
  quotation: QuotationAddressInput & { customer: QuotationCustomerAddressSource },
): QuotationAddressSnapshot {
  const defaults = customerToBillingDefaults(quotation.customer);
  return {
    companyName:
      trimOrNull(quotation.billingCompanyName) ?? defaults.companyName,
    contactName:
      trimOrNull(quotation.billingContactName) ?? defaults.contactName,
    phone: trimOrNull(quotation.billingPhone) ?? defaults.phone,
    address: trimOrNull(quotation.billingAddress) ?? defaults.address,
    city: trimOrNull(quotation.billingCity) ?? defaults.city,
    state: trimOrNull(quotation.billingState) ?? defaults.state,
    pincode: trimOrNull(quotation.billingPincode) ?? defaults.pincode,
    gstNumber: trimOrNull(quotation.billingGstNumber) ?? defaults.gstNumber,
  };
}

export function quotationToShippingSnapshot(
  quotation: QuotationAddressInput & {
    customer: QuotationCustomerAddressSource;
    shippingSameAsBilling?: boolean | null;
  },
): QuotationAddressSnapshot {
  const billing = quotationToBillingSnapshot(quotation);
  if (quotation.shippingSameAsBilling !== false) return billing;

  return {
    companyName:
      trimOrNull(quotation.shippingCompanyName) ?? billing.companyName,
    contactName:
      trimOrNull(quotation.shippingContactName) ?? billing.contactName,
    phone: trimOrNull(quotation.shippingPhone) ?? billing.phone,
    address: trimOrNull(quotation.shippingAddress) ?? billing.address,
    city: trimOrNull(quotation.shippingCity) ?? billing.city,
    state: trimOrNull(quotation.shippingState) ?? billing.state,
    pincode: trimOrNull(quotation.shippingPincode) ?? billing.pincode,
    gstNumber: trimOrNull(quotation.shippingGstNumber) ?? billing.gstNumber,
  };
}
