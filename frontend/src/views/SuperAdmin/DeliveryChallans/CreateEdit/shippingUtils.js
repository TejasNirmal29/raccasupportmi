import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";

export const CUSTOMER_DERIVED_SHIPPING_FIELDS = [
  "shippingCompanyName",
  "shippingContactName",
  "shippingPhone",
  "shippingAddress",
  "shippingCity",
  "shippingState",
  "shippingPincode",
  "shippingGstNumber",
];

function normalizeField(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export function buildDerivedShippingFromCustomer(customer) {
  if (!customer) return null;
  return {
    shippingCompanyName: customer.companyName || "",
    shippingContactName: customer.pocName || "",
    shippingPhone: customerContactPhone(customer),
    shippingAddress: customer.address || "",
    shippingCity: customer.city || "",
    shippingState: customer.state || "",
    shippingPincode: customer.pincode || "",
    shippingGstNumber: customer.gstNumber || "",
  };
}

/**
 * Compute shipping field updates when a customer is selected or prefilled.
 * - Empty fields are populated from the new customer.
 * - Non-empty fields that match `prevDerived` (proven derived) are refreshed.
 * - Non-empty fields with custom overrides or unknown provenance (`prevDerived` missing) are preserved.
 */
export function computeRefreshedShippingFields(
  currentValues,
  nextCustomer,
  prevDerived,
) {
  const nextDerived = buildDerivedShippingFromCustomer(nextCustomer);
  if (!nextDerived) {
    return { updates: {}, nextDerived: prevDerived ?? null };
  }

  const updates = {};
  for (const field of CUSTOMER_DERIVED_SHIPPING_FIELDS) {
    const currentVal = currentValues?.[field];
    const normalizedCurrent = normalizeField(currentVal);
    if (!normalizedCurrent) {
      updates[field] = nextDerived[field];
      continue;
    }
    if (
      prevDerived &&
      Object.prototype.hasOwnProperty.call(prevDerived, field) &&
      normalizedCurrent === normalizeField(prevDerived[field])
    ) {
      updates[field] = nextDerived[field];
    }
  }

  return { updates, nextDerived };
}
