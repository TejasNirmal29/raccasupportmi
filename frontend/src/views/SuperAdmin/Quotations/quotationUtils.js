import { getGstStateName } from "./gstStateCodes";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
import { STATUS_CONFIG } from "./design/tokens";

export const QUOTATION_STATUS_COLORS = {
  DRAFT: "default",
  SENT: "success",
  ACCEPTED: "success",
  REJECTED: "error",
  EXPIRED: "warning",
  CONVERTED: "purple",
  CLOSED: "default",
};

export function formatQuotationStatusLabel(status) {
  if (!status) return "—";
  return STATUS_CONFIG[status]?.label || status;
}

/** Statuses that cannot be edited (must Duplicate). ACCEPTED and EXPIRED stay editable. */
export const QUOTATION_LOCKED_STATUSES = [
  "REJECTED",
  "CONVERTED",
  "CLOSED",
];

export const QUOTATION_CLOSE_REASON_OPTIONS = [
  { value: "REQUIREMENT_CLOSED", label: "Requirement closed" },
  { value: "CUSTOMER_CHANGED_MIND", label: "Customer changed mind" },
  { value: "OTHER", label: "Others" },
];

export function quotationCloseReasonLabel(reason) {
  if (!reason) return "—";
  return (
    QUOTATION_CLOSE_REASON_OPTIONS.find((o) => o.value === reason)?.label || reason
  );
}

export function isQuotationEditable(status) {
  return Boolean(status) && !QUOTATION_LOCKED_STATUSES.includes(status);
}

/**
 * Calendar-date compare aligned with backend isPastValidityDate (UTC day).
 * `value` is a dayjs (DatePicker); Y-M-D is the intended @db.Date.
 */
export function isValidUntilCurrentUtc(value, asOf = new Date()) {
  if (!value || typeof value.year !== "function") return false;
  const until = Date.UTC(value.year(), value.month(), value.date());
  const today = Date.UTC(
    asOf.getUTCFullYear(),
    asOf.getUTCMonth(),
    asOf.getUTCDate(),
  );
  return until >= today;
}

/** Mirror backend pickExpiredReviveStatus for form UX before save. */
export function pickExpiredReviveStatus({
  lastFromStatusBeforeExpire,
  sentAt,
} = {}) {
  if (lastFromStatusBeforeExpire === "SENT") return "SENT";
  if (lastFromStatusBeforeExpire === "DRAFT") return "DRAFT";
  if (sentAt) return "SENT";
  return "DRAFT";
}

/** fromStatus of the latest transition into EXPIRED (status history desc). */
export function lastStatusBeforeExpire(statusHistory) {
  if (!Array.isArray(statusHistory) || statusHistory.length === 0) return null;
  const sorted = [...statusHistory].sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return tb - ta;
  });
  const row = sorted.find((h) => h.toStatus === "EXPIRED");
  return row?.fromStatus ?? null;
}

export function hasPendingQuotationApproval(quotation) {
  return (quotation?.approvals ?? []).some((a) => a.status === "PENDING");
}

/** Status + pending-approval gate for edit actions. */
export function canEditQuotationRecord(quotation) {
  if (!quotation) return false;
  // Pending approvals are auto-cancelled on save (approval UI retired).
  return isQuotationEditable(quotation.status);
}

/** Editor transitions (no approve permission required). */
const EDIT_STATUS_TRANSITIONS = {
  DRAFT: ["SENT"],
  SENT: ["DRAFT"],
  EXPIRED: ["DRAFT", "SENT"],
};

/**
 * Status Select options for the quotation form — editor transitions only.
 * ACCEPTED / REJECTED are not set via PATCH (legacy approve endpoints remain unused in UI).
 */
export function getAllowedStatusOptions(currentStatus) {
  const current = currentStatus || "DRAFT";
  const allowed = new Set([current]);
  for (const s of EDIT_STATUS_TRANSITIONS[current] || []) allowed.add(s);
  return [...allowed].map((value) => ({
    value,
    label: formatQuotationStatusLabel(value),
  }));
}

export const QUOTATION_STATUS_OPTIONS = [
  ...Object.keys(QUOTATION_STATUS_COLORS)
    .filter((s) => s !== "CONVERTED" && s !== "EXPIRED")
    .map((s) => ({
      value: s,
      label: formatQuotationStatusLabel(s),
    })),
];

/** Canonical quotation date format (UI + API payload). */
export const QUOTATION_DATE_FORMAT = "DD/MM/YYYY";

const DMY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** UTC calendar-day timestamp (ms) for @db.Date comparisons. */
export function quotationUtcDayMs(value) {
  if (value == null || value === "") return NaN;
  if (typeof value === "string") {
    const trimmed = value.trim();
    const dmy = DMY_RE.exec(trimmed);
    if (dmy) {
      return Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    }
    const ymd = YMD_RE.exec(trimmed);
    if (ymd) {
      return Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    }
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return NaN;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Format any API/date value as DD/MM/YYYY (UTC date parts for @db.Date). */
export function formatQuotationDate(value) {
  if (!value) return "—";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (DMY_RE.test(trimmed)) return trimmed;
    const ymd = YMD_RE.exec(trimmed);
    if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/** dayjs → DD/MM/YYYY string for create/update API. */
export function toQuotationDatePayload(dayjsValue) {
  if (!dayjsValue) return null;
  return dayjsValue.format(QUOTATION_DATE_FORMAT);
}

export function formatQuotationCurrency(value) {
  const n = Number(value) || 0;
  const whole = Number.isInteger(n) || Math.abs(n - Math.round(n)) < 0.005;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(whole ? Math.round(n) : n);
}

/** Client-side line preview (estimate only — final tax is computed on save). */
export function computeLinePreview(
  lineItem,
  gstEnabled = true,
  showDiscount = true,
) {
  const qty = Number(lineItem?.quantity) || 0;
  const price = Number(lineItem?.unitPrice) || 0;
  const disc = showDiscount ? Number(lineItem?.discountPercent) || 0 : 0;
  const gst = gstEnabled ? Number(lineItem?.gstRate) || 0 : 0;
  const lineSub = qty * price;
  const lineDisc = lineSub * (Math.min(100, Math.max(0, disc)) / 100);
  const taxable = lineSub - lineDisc;
  const tax = taxable * (gst / 100);
  return {
    lineSub,
    lineDisc,
    taxable,
    tax,
    lineTotal: taxable + tax,
  };
}

/** Client-side quote totals preview for the pricing sidebar. */
export function previewQuoteTotals(
  lineItems,
  isInterState = false,
  gstEnabled = true,
  showDiscount = true,
) {
  let subtotal = 0;
  let discountTotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  for (const li of lineItems || []) {
    const { lineSub, lineDisc, taxable } = computeLinePreview(
      li,
      gstEnabled,
      showDiscount,
    );
    const gstRate = gstEnabled ? Number(li?.gstRate) || 0 : 0;
    const tax = round2(taxable * (gstRate / 100));
    subtotal += lineSub;
    discountTotal += lineDisc;
    if (gstEnabled) {
      if (isInterState) {
        igst += tax;
      } else {
        const half = round2(tax / 2);
        cgst += half;
        sgst += round2(tax - half);
      }
    }
  }

  const taxTotal = round2(cgst + sgst + igst);
  return {
    subtotal: round2(subtotal),
    discountTotal: round2(discountTotal),
    taxableAmount: round2(subtotal - discountTotal),
    cgst: round2(cgst),
    sgst: round2(sgst),
    igst: round2(igst),
    taxTotal,
    grandTotal: round2(subtotal - discountTotal + taxTotal),
  };
}

/**
 * Estimate inter-state for UI preview (mirrors backend resolveIsInterState).
 * Prefer place-of-supply state; use billing GSTIN only when place is missing.
 */
export function estimateIsInterState(
  billingState,
  companyGstStateCode,
  getStateName,
  billingGstNumber,
) {
  const companyCode = String(companyGstStateCode ?? "").trim();
  if (!companyCode) return false;

  const place = String(billingState ?? "").trim();
  if (place) {
    if (/^\d{2}$/.test(place)) return companyCode !== place;
    const companyName = getStateName ? getStateName(companyCode) : null;
    if (companyName) {
      const norm = (v) =>
        String(v)
          .trim()
          .toLowerCase()
          .replace(/&/g, " and ")
          .replace(/[^a-z0-9]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      const normalizedPlace = norm(place);
      const normalizedCompany = norm(companyName);
      return !(
        normalizedPlace === normalizedCompany ||
        normalizedPlace.endsWith(` ${normalizedCompany}`)
      );
    }
  }

  const gstin = String(billingGstNumber ?? "").trim();
  return gstin.length >= 2 && /^\d{2}/.test(gstin)
    ? companyCode !== gstin.slice(0, 2)
    : false;
}

export const LINE_ITEM_LIMITS = {
  sku: 50,
  uom: 20,
  hsnSac: 50,
  /** Unified SKU / HSN blank — capped by `sku` API max when dual-written. */
  skuHsn: 50,
  product: 200,
  description: 10000,
  warrantyNotes: 500,
};

export function combinedHsnSku(item) {
  const hsn = item?.hsnSac?.trim();
  const sku = item?.sku?.trim();
  if (hsn && sku && hsn !== sku) return `${hsn} / ${sku}`;
  return hsn || sku || "";
}

export function parseDefaultWarrantyMonths(settings) {
  const raw = settings?.defaultWarranty?.trim();
  if (!raw) return null;
  const monthMatch = raw.match(/(\d+)\s*month/i);
  if (monthMatch) return Number(monthMatch[1]);
  const yearMatch = raw.match(/(\d+)\s*year/i);
  if (yearMatch) return Number(yearMatch[1]) * 12;
  return null;
}

export function splitProductAndDescription(combined = "") {
  const lines = combined.split(/\r?\n/);
  const product = lines[0]?.trim() ?? "";
  const description = lines.slice(1).join("\n").trim();
  return { product, description };
}

export function joinProductAndDescription(product, description) {
  const title = String(product ?? "").trim();
  const specs = String(description ?? "").trim();
  if (!title) return specs;
  if (!specs) return title;
  return `${title}\n${specs}`;
}

export const QUOTE_NOTE_SAMPLE = `Terms of Sale

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Delivery is subject to product availability and agreed shipping terms.
(4) Payment terms are as agreed between the parties.
(5) Warranty and support are as per manufacturer / supplier policy.
(6) Title and risk pass to the buyer upon delivery to the agreed ship-to address.`;

export const TERMS_CATEGORY_OPTIONS = [
  { value: "GENERAL", label: "General" },
  { value: "IT", label: "IT" },
  { value: "ELV", label: "ELV" },
  { value: "NETWORKING", label: "Networking" },
  { value: "SOFTWARE", label: "Software" },
  { value: "PROFORMA_INVOICE", label: "Proforma Invoice" },
];

export const TERMS_PRESET_KEYS = [
  "IT",
  "ELV",
  "NETWORKING",
  "SOFTWARE",
  "PROFORMA_INVOICE",
];

export const DEFAULT_TERMS_PRESETS = {
  IT: `Terms of Sale — IT

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Hardware delivery is subject to stock availability and lead times confirmed at order.
(4) Payment terms are as agreed between the parties.
(5) Manufacturer warranty applies unless a separate AMC / support agreement is signed.
(6) Configuration, licensing, and activation credentials (if any) will be shared after payment clearance.
(7) Title and risk pass to the buyer upon delivery to the agreed ship-to address.`,
  ELV: `Terms of Sale — ELV

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Site readiness (power, civil works, access, and mounting surfaces) is the customer's responsibility unless included in scope.
(4) Cabling routes and device locations are subject to joint site survey confirmation.
(5) Payment terms are as agreed between the parties.
(6) Warranty covers supplied equipment as per manufacturer policy; installation workmanship warranty as stated in the quote.
(7) Extra materials, rework due to site changes, or out-of-scope civil work will be charged separately.`,
  NETWORKING: `Terms of Sale — Networking

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Network design assumptions are based on information provided; changes may revise BOM and price.
(4) Structured cabling / rack / UPS readiness (if not in scope) must be available before installation.
(5) Payment terms are as agreed between the parties.
(6) Active equipment warranty is as per OEM; configuration backup remains the customer's responsibility after handover.
(7) Throughput and coverage depend on site conditions, interference, and licensed spectrum where applicable.`,
  SOFTWARE: `Terms of Sale — Software

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) License counts, modules, and subscription terms are as listed in this quote.
(4) Payment terms are as agreed between the parties; licenses are activated after payment clearance.
(5) Support / AMC (if included) applies only for the stated period and scope.
(6) Customer must provide required access, environments, and stakeholder availability for implementation.
(7) Unauthorized copying, redistribution, or use beyond licensed seats is prohibited.`,
  PROFORMA_INVOICE: `Terms of Sale — Proforma Invoice

(1) Pricing is valid until the expiry date shown on this proforma invoice unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Delivery is subject to product availability and agreed shipping terms.
(4) Payment terms are as agreed between the parties.
(5) Warranty and support are as per manufacturer / supplier policy.`,
};

const isTermsPresetKey = (key) =>
  typeof key === "string" && key !== "GENERAL" && /^[A-Z][A-Z0-9_]{0,39}$/.test(key);

export function termsPresetKeys(stored) {
  const customKeys = stored && typeof stored === "object"
    ? Object.keys(stored).filter(isTermsPresetKey)
    : [];
  return [...new Set([...TERMS_PRESET_KEYS, ...customKeys])];
}

export function normalizeTermsPresets(stored) {
  const base = { ...DEFAULT_TERMS_PRESETS };
  if (!stored || typeof stored !== "object") return base;
  for (const [key, value] of Object.entries(stored)) {
    if (isTermsPresetKey(key) && typeof value === "string" && value.trim()) {
      base[key] = value.trim().slice(0, 8000);
    }
  }
  return base;
}

/** Resolve terms body for a category from settings. */
export function resolveTermsForCategory(category, settings) {
  const key = category || "GENERAL";
  const presets = normalizeTermsPresets(settings?.termsPresets);
  if (key === "GENERAL") {
    return (settings?.defaultTerms?.trim() || QUOTE_NOTE_SAMPLE).trim();
  }
  return (presets[key]?.trim() || settings?.defaultTerms?.trim() || "").trim();
}

export function termsCategoryLabel(category) {
  const known = TERMS_CATEGORY_OPTIONS.find((o) => o.value === category)?.label;
  if (known) return known;
  if (!category) return "General";
  return String(category)
    .split("_")
    .map((word) => word.length <= 3 ? word : `${word[0]}${word.slice(1).toLowerCase()}`)
    .join(" ");
}

export function termsCategoryOptions(settings) {
  const presets = normalizeTermsPresets(settings?.termsPresets);
  const builtInOptions = [...TERMS_CATEGORY_OPTIONS];
  const builtInValues = new Set(builtInOptions.map((option) => option.value));
  const customOptions = termsPresetKeys(presets)
    .filter((value) => !builtInValues.has(value))
    .map((value) => ({ value, label: termsCategoryLabel(value) }));
  return [...builtInOptions, ...customOptions];
}

export function isHtmlContent(text = "") {
  return /<[a-z][\s\S]*>/i.test(String(text));
}

/** Strip tags for safe display — never render raw HTML from quotation terms. */
export function toPlainTextContent(text = "") {
  const raw = String(text ?? "");
  if (!raw) return "";
  if (typeof document !== "undefined") {
    const el = document.createElement("div");
    el.innerHTML = raw;
    return (el.textContent || el.innerText || "").trim();
  }
  return raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export function buildQuotationExportFilename(
  customerName,
  issueDate,
  ext = "pdf",
) {
  const safe = (customerName || "Quotation")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const datePart = formatQuotationDate(issueDate ?? new Date()).replace(
    /\//g,
    "-",
  );
  return `${safe} Quote ${datePart}.${ext}`;
}

export { buildQuotationSubjectPdfFilename } from "./quotationSubjectPdfFilename.js";

export async function validateExportBlob(blob) {
  if (!blob || !(blob instanceof Blob)) {
    throw new Error("Export returned an invalid file");
  }
  if (blob.size === 0) {
    throw new Error("Export returned an empty file");
  }
  if (
    blob.type?.includes("application/json") ||
    blob.type?.includes("text/plain")
  ) {
    const text = await blob.text();
    let message = "Export failed";
    try {
      const parsed = JSON.parse(text);
      message =
        parsed?.message ||
        parsed?.messages?.[0] ||
        parsed?.error ||
        message;
    } catch {
      if (text) message = text.slice(0, 200);
    }
    throw new Error(message);
  }
  return blob;
}

export const QUOTATION_ADDRESS_LIMITS = {
  companyName: 200,
  contactName: 120,
  phone: 30,
  address: 500,
  city: 100,
  state: 100,
  pincode: 12,
  gstNumber: 20,
};

const BILLING_KEYS = [
  "billingCompanyName",
  "billingContactName",
  "billingPhone",
  "billingAddress",
  "billingCity",
  "billingState",
  "billingPincode",
  "billingGstNumber",
];

const SHIPPING_KEYS = [
  "shippingCompanyName",
  "shippingContactName",
  "shippingPhone",
  "shippingAddress",
  "shippingCity",
  "shippingState",
  "shippingPincode",
  "shippingGstNumber",
];

export function customerToBillingFormValues(customer) {
  if (!customer) return {};
  const gstin = customer.gstNumber ?? "";
  return {
    billingCompanyName: customer.companyName ?? "",
    billingContactName: customer.pocName ?? "",
    billingPhone: customerContactPhone(customer),
    billingAddress: customer.address ?? "",
    billingCity: customer.city ?? "",
    billingState:
      customer.state?.trim() ||
      getGstStateName(String(gstin).trim().slice(0, 2)) ||
      "",
    billingPincode: customer.pincode ?? "",
    billingGstNumber: gstin,
  };
}

export function billingValuesToShipping(billing = {}) {
  return {
    shippingCompanyName: billing.billingCompanyName ?? "",
    shippingContactName: billing.billingContactName ?? "",
    shippingPhone: billing.billingPhone ?? "",
    shippingAddress: billing.billingAddress ?? "",
    shippingCity: billing.billingCity ?? "",
    shippingState: billing.billingState ?? "",
    shippingPincode: billing.billingPincode ?? "",
    shippingGstNumber: billing.billingGstNumber ?? "",
  };
}

export function quotationToAddressFormValues(quotation) {
  if (!quotation) return { shippingSameAsBilling: true };
  const billingDefaults = customerToBillingFormValues(quotation.customer);
  const billing = Object.fromEntries(
    BILLING_KEYS.map((key) => [
      key,
      quotation[key] ?? billingDefaults[key] ?? "",
    ]),
  );
  const shippingSameAsBilling = quotation.shippingSameAsBilling !== false;
  const shipping = shippingSameAsBilling
    ? billingValuesToShipping(billing)
    : Object.fromEntries(
        SHIPPING_KEYS.map((key) => [
          key,
          quotation[key] ?? billing[key.replace("shipping", "billing")] ?? "",
        ]),
      );
  return {
    shippingSameAsBilling,
    ...billing,
    ...shipping,
  };
}

export const EMPTY_BANK_ACCOUNT = {
  bankName: "",
  bankAccountName: "",
  bankAccount: "",
  ifsc: "",
  bankBranch: "",
  swift: "",
};

/** Normalize settings banks into exactly two form slots (legacy scalars → bank 1). */
export function bankAccountsForForm(settings) {
  const accounts = Array.isArray(settings?.bankAccounts)
    ? settings.bankAccounts
    : [];
  const bank0 = accounts[0]
    ? { ...EMPTY_BANK_ACCOUNT, ...accounts[0] }
    : {
        ...EMPTY_BANK_ACCOUNT,
        bankName: settings?.bankName || "",
        bankAccountName: settings?.bankAccountName || "",
        bankAccount: settings?.bankAccount || "",
        ifsc: settings?.ifsc || "",
        bankBranch: settings?.bankBranch || "",
        swift: settings?.swift || "",
      };
  const bank1 = accounts[1]
    ? { ...EMPTY_BANK_ACCOUNT, ...accounts[1] }
    : { ...EMPTY_BANK_ACCOUNT };
  return [bank0, bank1];
}

/** Build API payload for up to 2 bank accounts (drops empty slots). */
export function bankAccountsPayload(accounts) {
  return (accounts || [])
    .slice(0, 2)
    .map((a) => ({
      bankName: a?.bankName?.trim() || null,
      bankAccountName: a?.bankAccountName?.trim() || null,
      bankAccount: a?.bankAccount?.trim() || null,
      ifsc: a?.ifsc?.trim() || null,
      bankBranch: a?.bankBranch?.trim() || null,
      swift: a?.swift?.trim() || null,
    }))
    .filter((a) => Object.values(a).some((v) => typeof v === "string" && v.length > 0));
}

/** Create defaults from logged-in profile. Technicians get designation "Technician" when unset. */
export function buildFromSignOffDefaults(user, { isTechnician = false } = {}) {
  return {
    fromName: user?.name?.trim() || "",
    fromTitle:
      user?.designation?.trim() || (isTechnician ? "Technician" : ""),
    fromPhone: user?.phone?.trim() || "",
    fromEmail: user?.email?.trim() || "",
  };
}
