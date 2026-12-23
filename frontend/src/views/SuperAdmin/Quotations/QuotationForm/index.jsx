import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Form,
  Button,
  Row,
  Col,
  Space,
  Typography,
  Divider,
  Spin,
  Alert,
  Steps,
  ConfigProvider,
  Switch,
  InputNumber,
  Segmented,
  Tooltip,
} from "antd";
import {
  PlusOutlined,
  FileTextOutlined,
  EnvironmentOutlined,
  ShoppingOutlined,
  CalculatorOutlined,
  ProfileOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import Constant from "@constants";
import { storedUomOrNull, DEFAULT_UOM, normalizeUom } from "@constants/uom";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import useQuotationBasePath from "@hooks/useQuotationBasePath";
import { purchaseEnquiryBasePath } from "@helpers/portalPaths";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { useBranch } from "@contexts/BranchContext";
import BranchCreateBanner from "@components/BranchCreateBanner";
import {
  useGetQuotationByIdQuery,
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
  useGetQuotationSettingsQuery,
  useLazyExportQuotationPdfQuery,
} from "@redux/api/quotationApi";
import {
  quotationToAddressFormValues,
  parseDefaultWarrantyMonths,
  previewQuoteTotals,
  estimateIsInterState,
  formatQuotationCurrency,
  toQuotationDatePayload,
  formatQuotationDate,
  resolveTermsForCategory,
  QUOTATION_DATE_FORMAT,
  buildFromSignOffDefaults,
  isQuotationEditable,
  hasPendingQuotationApproval,
  formatQuotationStatusLabel,
  validateExportBlob,
} from "../quotationUtils";
import { getGstStateName } from "../gstStateCodes";
import { QuotationModuleShell, Q } from "../design";
import QuotationAddressSection, {
  applyCustomerBillingToForm,
} from "./QuotationAddressSection";
import FormSection from "./FormSection";
import LineItemRow, {
  createEmptyLineItem,
} from "./LineItemRow";
import {
  lineSkuHsnBlank,
  productSelectLabel,
  reorderLineItems,
} from "@views/SuperAdmin/Inventory/productUtils";
import QuotationDetailsSection from "./QuotationDetailsSection";
import QuotationTermsSection from "./QuotationTermsSection";
import QuotationFromSection from "./QuotationFromSection";
import QuotationEditHeader from "./QuotationEditHeader";
import PricingSummary from "./PricingSummary";
import BuybackSection, { createEmptyBuybackItem } from "./BuybackSection";
import ReviewStep from "./ReviewStep";
import { FormActionBar } from "./formUi";
import {
  cloneSnapshot,
  quoteLineLabel,
  showUndo,
} from "@utils/undoToast";
import { computeEdgeScrollDelta } from "./dragAutoScroll";

dayjs.extend(customParseFormat);
const { Text } = Typography;

const WIZARD_STEPS = [
  { title: "Customer & addresses" },
  { title: "Products" },
  { title: "Terms & sign-off" },
  { title: "Review" },
];

const BILLING_CORE_FIELDS = [
  "customerId",
  "status",
  "issueDate",
  "validUntil",
  "billingCompanyName",
  "billingAddress",
  "billingCity",
  "billingState",
  "billingGstNumber",
];

const SHIPPING_CORE_FIELDS = [
  "shippingCompanyName",
  "shippingAddress",
  "shippingCity",
  "shippingState",
  "shippingGstNumber",
];

function parseWizardStep(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 3) return 0;
  return Math.floor(n);
}

function isBlankLineItem(item) {
  return !item?.description?.trim() && !item?.productId;
}

function isFilledLineItem(item) {
  return Boolean(
    item?.description?.trim() &&
      item.quantity != null &&
      item.unitPrice != null,
  );
}

/** Remove empty placeholder rows only — never drop in-progress or complete lines. */
function stripBlankLineItems(items) {
  return (items ?? []).filter((item) => !isBlankLineItem(item));
}

function mapLineItemsPayload(values, { showDiscount = false, defaultUom } = {}) {
  return (values.lineItems ?? [])
    .filter(isFilledLineItem)
    .map((item, index) => {
      const code = lineSkuHsnBlank(item) || null;
      return {
        sortOrder: index,
        lineType: "PRODUCT",
        productId: item.productId || null,
        description: item.description.trim(),
        sku: code,
        uom: storedUomOrNull(item.uom) || defaultUom || DEFAULT_UOM,
        hsnSac: code,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        purchasePrice: (() => {
          if (item.purchasePrice == null || item.purchasePrice === "") return null;
          const n = Number(item.purchasePrice);
          return Number.isFinite(n) ? n : null;
        })(),
        discountPercent: showDiscount ? item.discountPercent ?? 0 : 0,
        // Keep the configured item rate while GST is off so the quote can
        // safely be switched back on later without losing its tax rates.
        gstRate: Number(item.gstRate) || 0,
        warrantyMonths:
          item.warrantyMonths != null ? Number(item.warrantyMonths) : null,
        warrantyNotes: null,
        internalNote: item.internalNote?.trim() || null,
      };
    });
}

function buildQuotationPayload(
  values,
  { isEdit, includeLineItems, gstEnabled = true, showDiscount = false, defaultUom },
) {
  const payload = {
    customerId: values.customerId,
    status: isEdit ? values.status : "DRAFT",
    issueDate: toQuotationDatePayload(values.issueDate),
    validUntil: toQuotationDatePayload(values.validUntil),
    placeOfSupply:
      (values.shippingSameAsBilling === false
        ? values.shippingState?.trim() || values.billingState?.trim()
        : values.billingState?.trim()) || null,
    gstEnabled,
    showSkuHsn: values.showSkuHsn === true,
    showUom: values.showUom !== false,
    showDiscount: values.showDiscount === true,
    terms: values.terms?.trim() || null,
    termsCategory: values.termsCategory || "GENERAL",
    notes: values.notes?.trim() || null,
    fromName: values.fromName?.trim() || null,
    fromTitle: values.fromTitle?.trim() || null,
    fromPhone: values.fromPhone?.trim() || null,
    fromEmail: values.fromEmail?.trim() || null,
    billingCompanyName: values.billingCompanyName?.trim() || null,
    billingContactName: values.billingContactName?.trim() || null,
    billingPhone: values.billingPhone?.trim() || null,
    billingAddress: values.billingAddress?.trim() || null,
    billingCity: values.billingCity?.trim() || null,
    billingState: values.billingState?.trim() || null,
    billingPincode: values.billingPincode?.trim() || null,
    billingGstNumber: values.billingGstNumber?.trim() || null,
    shippingSameAsBilling: values.shippingSameAsBilling !== false,
    shippingCompanyName: values.shippingCompanyName?.trim() || null,
    shippingContactName: values.shippingContactName?.trim() || null,
    shippingPhone: values.shippingPhone?.trim() || null,
    shippingAddress: values.shippingAddress?.trim() || null,
    shippingCity: values.shippingCity?.trim() || null,
    shippingState: values.shippingState?.trim() || null,
    shippingPincode: values.shippingPincode?.trim() || null,
    shippingGstNumber: values.shippingGstNumber?.trim() || null,
    ...(values.branchId ? { branchId: values.branchId } : {}),
  };

  if (includeLineItems) {
    payload.lineItems = mapLineItemsPayload(values, {
      showDiscount,
      defaultUom,
    });
  }

  return payload;
}

export default function QuotationForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form] = Form.useForm();
  const notify = useNotifier();
  const perms = useQuotationPermissions();
  const { can } = useModulePermission();
  const base = useQuotationBasePath();
  const { pathname } = useLocation();
  const enquiryBase = purchaseEnquiryBasePath(pathname);
  const { createBranchId, branches } = useBranch();
  const canSave = isEdit ? perms.canEdit : perms.canCreate;
  const user = useSelector((s) => s.auth?.user);
  const isTechnician = Helpers.hasRole(user, Constant.Role.TECHNICIAN);
  const fromRequired = isTechnician;
  const fromAutofillDone = useRef(false);
  const formShellRef = useRef(null);
  const savingRef = useRef(false);
  const hydratedIdRef = useRef(null);
  const latestUpdatedAtRef = useRef(null);
  const appliedCustomerBillingRef = useRef(null);

  // Create flow must always start at step 0 (ignore ?step= deep links).
  const currentStep = isEdit
    ? parseWizardStep(searchParams.get("step"))
    : 0;

  const setWizardStep = (step) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("step", String(step));
        return next;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    if (isEdit) return;
    if (searchParams.get("step") && searchParams.get("step") !== "0") {
      setWizardStep(0);
    }
  }, [isEdit, searchParams]);

  const watchedLineItems = Form.useWatch("lineItems", form);
  const billingState = Form.useWatch("billingState", form);
  const billingGstNumber = Form.useWatch("billingGstNumber", form);
  const shippingSameAsBilling = Form.useWatch("shippingSameAsBilling", form);
  const shippingState = Form.useWatch("shippingState", form);
  const watchedGstEnabled = Form.useWatch("gstEnabled", form);
  const watchedBranchId = Form.useWatch("branchId", form);
  const watchedShowSkuHsn = Form.useWatch("showSkuHsn", form);
  const watchedShowDiscount = Form.useWatch("showDiscount", form);
  const lineItems = useMemo(() => watchedLineItems ?? [], [watchedLineItems]);

  const { data: existingRes, isFetching: loadingQuotation } =
    useGetQuotationByIdQuery(id, { skip: !isEdit });
  const quotation = existingRes?.data;
  const hasPendingApproval = hasPendingQuotationApproval(quotation);
  const quoteLocked =
    isEdit &&
    Boolean(quotation?.status && !isQuotationEditable(quotation.status));
  const canSaveUnlocked = canSave && !quoteLocked;
  const { data: settingsRes } = useGetQuotationSettingsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const settings = settingsRes?.data;
  const defaultValidityDays = Number(settings?.defaultValidityDays) || 7;
  const defaultUom =
    normalizeUom(settings?.defaultUom) || DEFAULT_UOM;
  const defaultWarrantyMonths = parseDefaultWarrantyMonths(settings);
  const companyName = settings?.companyName?.trim() || "Racca Infotech";
  const gstEnabled = watchedGstEnabled !== false;
  const showSkuHsn = watchedShowSkuHsn === true;
  const showUom = true;
  const showDiscount = watchedShowDiscount === true;
  const placeOfSupply =
    shippingSameAsBilling === false
      ? shippingState || billingState
      : billingState;
  const defaultGstRate =
    gstEnabled && settings?.defaultGstRate != null
      ? Number(settings.defaultGstRate)
      : gstEnabled
        ? 18
        : 0;

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [productsTotal, setProductsTotal] = useState(null);
  const [buybacks, setBuybacks] = useState([]);
  const [pricingMode, setPricingMode] = useState("per-line");
  /**
   * Remount Form.List after hydrate + every reorder.
   * Ant Design Form.List move() leaves ProductSearchSelect labels stuck; rewriting
   * lineItems + remounting is the reliable fix (create and edit).
   */
  const [lineListEpoch, setLineListEpoch] = useState(0);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [edgeScrollDir, setEdgeScrollDir] = useState(null);
  const [reorderHintDismissed, setReorderHintDismissed] = useState(() => {
    try {
      return window.localStorage?.getItem("racca.quoteReorderHintDismissed") === "1";
    } catch {
      return false;
    }
  });

  const dismissReorderHint = () => {
    setReorderHintDismissed(true);
    try {
      window.localStorage?.setItem("racca.quoteReorderHintDismissed", "1");
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  };

  useEffect(() => {
    if (dragIndex === null) {
      setEdgeScrollDir(null);
      return undefined;
    }

    let rafId = null;
    let lastClientY = null;

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastClientY = null;
      setEdgeScrollDir(null);
    };

    const tick = () => {
      if (lastClientY === null) {
        rafId = null;
        setEdgeScrollDir(null);
        return;
      }
      const delta = computeEdgeScrollDelta(lastClientY, window.innerHeight);
      if (delta !== 0) {
        setEdgeScrollDir(delta < 0 ? "up" : "down");
        window.scrollBy(0, delta);
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
        setEdgeScrollDir(null);
      }
    };

    const handleWindowDragOver = (e) => {
      lastClientY = e.clientY;
      const delta = computeEdgeScrollDelta(lastClientY, window.innerHeight);
      setEdgeScrollDir(delta === 0 ? null : delta < 0 ? "up" : "down");
      if (rafId === null && delta !== 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener("dragover", handleWindowDragOver, { passive: true });
    window.addEventListener("drop", stopLoop);
    window.addEventListener("dragend", stopLoop);
    window.addEventListener("blur", stopLoop);

    return () => {
      stopLoop();
      window.removeEventListener("dragover", handleWindowDragOver);
      window.removeEventListener("drop", stopLoop);
      window.removeEventListener("dragend", stopLoop);
      window.removeEventListener("blur", stopLoop);
    };
  }, [dragIndex]);
  /** Re-applies lines after remount so Form.List unmount cannot drop values. */
  const pendingLineItemsRef = useRef(null);
  const [createQuotation, { isLoading: creating }] = useCreateQuotationMutation();
  const [updateQuotation, { isLoading: updating }] = useUpdateQuotationMutation();
  const [exportPreviewPdf, { isFetching: previewingPdf }] =
    useLazyExportQuotationPdfQuery();
  const saving = creating || updating;

  useEffect(() => {
    if (!pendingLineItemsRef.current) return;
    form.setFieldsValue({ lineItems: pendingLineItemsRef.current });
    pendingLineItemsRef.current = null;
  }, [lineListEpoch, form]);

  const selectedBranchGstState =
    (branches ?? []).find((branch) => branch.id === watchedBranchId)?.gstin?.slice(0, 2);
  const supplierGstState =
    isEdit && quotation?.status !== "DRAFT"
      ? quotation?.companyGstState
      : selectedBranchGstState || settings?.companyGstState;
  const isInterState = useMemo(
    () =>
      gstEnabled
        ? estimateIsInterState(
            placeOfSupply,
            supplierGstState,
            getGstStateName,
            billingGstNumber,
          )
        : false,
    [gstEnabled, placeOfSupply, billingGstNumber, supplierGstState],
  );

  const pricingTotals = useMemo(
    () => previewQuoteTotals(lineItems, isInterState, gstEnabled, showDiscount),
    [lineItems, isInterState, gstEnabled, showDiscount],
  );

  const applyProductsTotal = ({ notifyUser = true } = {}) => {
    const total = Number(productsTotal);
    if (!Number.isFinite(total) || total < 0) {
      notify("error", {
        message: "Enter a valid products total",
        description: "The total must be zero or greater.",
      });
      return;
    }

    const currentItems = form.getFieldValue("lineItems") ?? [];
    const pricedIndexes = currentItems.reduce((indexes, item, index) => {
      if (
        (item?.description?.trim() || item?.productId) &&
        Number(item?.quantity) > 0
      ) {
        indexes.push(index);
      }
      return indexes;
    }, []);

    if (pricedIndexes.length === 0) {
      notify("warning", {
        message: "Add products before applying a total",
      });
      return;
    }

    const totalQuantity = pricedIndexes.reduce(
      (sum, index) => sum + Number(currentItems[index].quantity),
      0,
    );
    if (!Number.isFinite(totalQuantity) || totalQuantity <= 0) return;

    const rounded = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
    let remaining = rounded(total);
    const nextItems = [...currentItems];

    pricedIndexes.forEach((index, position) => {
      const quantity = Number(currentItems[index].quantity);
      const lineAmount =
        position === pricedIndexes.length - 1
          ? remaining
          : rounded((total * quantity) / totalQuantity);
      const unitPrice = rounded(lineAmount / quantity);
      nextItems[index] = { ...nextItems[index], unitPrice };
      remaining = rounded(remaining - rounded(quantity * unitPrice));
    });

    form.setFieldsValue({ lineItems: nextItems });
    if (notifyUser) {
      notify("success", {
        message: "Products total applied",
        description:
          "Unit prices were allocated by product quantity. You can still edit any line.",
      });
    }
  };

  const applyFromProfileDefaults = () => {
    form.setFieldsValue(
      buildFromSignOffDefaults(user, { isTechnician }),
    );
  };

  const createPdfPreviewWindow = () => {
    const previewWindow = window.open("about:blank", "_blank");
    if (previewWindow) {
      previewWindow.opener = null;
      previewWindow.document.title = "Quotation preview";
      const message = previewWindow.document.createElement("p");
      message.textContent = "Preparing quotation PDF...";
      message.style.fontFamily = "sans-serif";
      message.style.padding = "24px";
      previewWindow.document.body.appendChild(message);
    }
    return previewWindow;
  };

  const openPdfPreview = async (quotationId, previewWindow) => {
    const result = await exportPreviewPdf({
      id: quotationId,
      documentType: "PROFORMA_INVOICE",
    });
    if (result.error) throw result.error;
    const blob = await validateExportBlob(result.data);
    const url = window.URL.createObjectURL(blob);

    if (previewWindow) {
      previewWindow.location.href = url;
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
  };

  const closePdfPreviewWindow = (previewWindow) => {
    if (previewWindow && !previewWindow.closed) {
      previewWindow.close();
    }
  };

  useEffect(() => {
    formShellRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [currentStep]);

  useEffect(() => {
    if (!quotation) return;
    if (hydratedIdRef.current === quotation.id) return;
    hydratedIdRef.current = quotation.id;
    appliedCustomerBillingRef.current = null;
    latestUpdatedAtRef.current = quotation.updatedAt ?? null;
    setSelectedCustomer(quotation.customer ?? null);
    const mappedLines =
      quotation.lineItems?.length > 0
        ? quotation.lineItems.map((item) => {
            const productLabel = item.product
              ? productSelectLabel(item.product)
              : item.productId
                ? item.description?.trim()?.split(/\n/)[0]?.trim() ||
                  "Product"
                : null;
            return {
              lineType: "PRODUCT",
              productId: item.productId ?? null,
              productLabel,
              description: item.description ?? "",
              sku: item.sku ?? "",
              uom: item.uom ?? defaultUom,
              hsnSac: lineSkuHsnBlank(item),
              quantity: Number(item.quantity),
              unitPrice: Number(item.unitPrice),
              purchasePrice: (() => {
                if (item.purchasePrice == null || item.purchasePrice === "") {
                  return null;
                }
                const n = Number(item.purchasePrice);
                return Number.isFinite(n) ? n : null;
              })(),
              discountPercent: Number(item.discountPercent),
              gstRate: Number(item.gstRate),
              warrantyMonths:
                item.warrantyMonths != null
                  ? Number(item.warrantyMonths)
                  : null,
              internalNote: item.internalNote ?? "",
            };
          })
        : [
            createEmptyLineItem({
              uom: defaultUom,
              gstRate: defaultGstRate,
            }),
          ];

    const termsCategory = quotation.termsCategory || "GENERAL";
    const termsText =
      quotation.terms?.trim() ||
      resolveTermsForCategory(termsCategory, settings);

    setPricingMode(quotation.pricingMode === "TOTAL" ? "total" : "per-line");
    setProductsTotal(
      quotation.combinedProductTotal != null
        ? Number(quotation.combinedProductTotal)
        : null,
    );

    form.setFieldsValue({
      customerId: quotation.customerId,
      status: quotation.status,
      issueDate: dayjs(
        formatQuotationDate(quotation.issueDate),
        QUOTATION_DATE_FORMAT,
      ),
      validUntil: dayjs(
        formatQuotationDate(quotation.validUntil),
        QUOTATION_DATE_FORMAT,
      ),
      termsCategory,
      terms: termsText,
      notes: quotation.notes,
      fromName: quotation.fromName ?? "",
      fromTitle: quotation.fromTitle ?? "",
      fromPhone: quotation.fromPhone ?? "",
      fromEmail: quotation.fromEmail ?? "",
      gstEnabled: quotation.gstEnabled !== false,
      showSkuHsn: quotation.showSkuHsn === true,
      showUom: true,
      showDiscount: quotation.showDiscount === true,
      pricingMode: quotation.pricingMode === "TOTAL" ? "TOTAL" : "PER_LINE",
      combinedProductTotal:
        quotation.combinedProductTotal != null
          ? Number(quotation.combinedProductTotal)
          : null,
      branchId: quotation.branchId || undefined,
      ...quotationToAddressFormValues(quotation),
      lineItems: mappedLines,
    });
    if (Array.isArray(quotation.buybacks)) {
      setBuybacks(
        quotation.buybacks.map((b) => ({
          id: b.id,
          productId: b.productId || null,
          productName: b.productName || "",
          sku: b.sku || "",
          quantity: Number(b.quantity ?? 1),
          totalCost: Number(b.totalCost ?? 0),
          remarks: b.remarks || "",
        })),
      );
    }
    pendingLineItemsRef.current = mappedLines;
    setLineListEpoch((e) => e + 1);
  }, [quotation, form, defaultUom, defaultGstRate, settings]);

  useEffect(() => {
    if (isEdit || !createBranchId) return;
    if (form.getFieldValue("branchId")) return;
    form.setFieldsValue({ branchId: createBranchId });
  }, [isEdit, createBranchId, form]);

  useEffect(() => {
    if (isEdit || !settings) return;
    form.setFieldsValue({
      gstEnabled: settings.gstEnabled !== false,
      showSkuHsn: false,
      showUom: true,
      showDiscount: false,
    });
  }, [isEdit, settings, form]);

  useEffect(() => {
    if (isEdit || !settings) return;
    const currentTerms = form.getFieldValue("terms");
    const currentCategory = form.getFieldValue("termsCategory");
    if (currentTerms?.trim()) return;
    const category = currentCategory || "GENERAL";
    form.setFieldsValue({
      termsCategory: category,
      terms: resolveTermsForCategory(category, settings),
    });
  }, [isEdit, settings, form]);

  useEffect(() => {
    if (!selectedCustomer?.id) return;

    // Opening an existing quote: keep saved billing, don't overwrite from customer.
    if (
      isEdit &&
      quotation?.customerId === selectedCustomer.id &&
      appliedCustomerBillingRef.current == null
    ) {
      appliedCustomerBillingRef.current = selectedCustomer.id;
      return;
    }

    if (appliedCustomerBillingRef.current === selectedCustomer.id) return;
    appliedCustomerBillingRef.current = selectedCustomer.id;
    applyCustomerBillingToForm(form, selectedCustomer);
  }, [selectedCustomer, isEdit, quotation?.customerId, form]);

  useEffect(() => {
    if (isEdit || !settings) return;

    const items = form.getFieldValue("lineItems") ?? [];
    const patch = {};
    if (items.some((item) => !item?.uom?.trim())) {
      patch.lineItems = items.map((item) => ({
        ...item,
        uom: item?.uom?.trim() || defaultUom,
      }));
    }
    if (defaultWarrantyMonths != null) {
      const nextItems = (patch.lineItems ?? items).map((item) => ({
        ...item,
        warrantyMonths: item?.warrantyMonths ?? defaultWarrantyMonths,
      }));
      patch.lineItems = nextItems;
    }

    if (!fromAutofillDone.current) {
      Object.assign(patch, buildFromSignOffDefaults(user, { isTechnician }));
      fromAutofillDone.current = true;
    }

    if (Object.keys(patch).length > 0) {
      form.setFieldsValue(patch);
    }
  }, [
    isEdit,
    settings,
    defaultUom,
    defaultWarrantyMonths,
    form,
    isTechnician,
    user,
  ]);

  const onCancel = () => {
    if (isEdit) {
      navigate(`${base}/${id}`);
      return;
    }
    navigate(base);
  };

  const getStepValidateFields = (step) => {
    if (step === 0) {
      const fields = [...BILLING_CORE_FIELDS];
      if (shippingSameAsBilling === false) {
        fields.push(...SHIPPING_CORE_FIELDS);
      }
      return fields;
    }
    if (step === 1) return ["lineItems"];
    if (step === 2) {
      const fields = ["notes", "terms"];
      if (fromRequired) {
        fields.push("fromName", "fromTitle", "fromPhone", "fromEmail");
      }
      return fields;
    }
    return ["lineItems"];
  };

  const getFieldsThroughStep = (throughStep) => {
    const fields = [];
    for (let s = 0; s <= throughStep; s += 1) {
      fields.push(...getStepValidateFields(s));
    }
    return [...new Set(fields)];
  };

  const saveCurrentStep = async ({
    finish = false,
    stay = false,
    createEnquiry = false,
    preview = false,
  } = {}) => {
    if (!canSaveUnlocked || savingRef.current || saving) return;
    const previewWindow = preview ? createPdfPreviewWindow() : null;
    savingRef.current = true;
    try {
      const step = finish || createEnquiry ? 3 : currentStep;

      const navigateAfterComplete = (data) => {
        const enquiry = data?.purchaseEnquiry;
        notify("success", {
          message: "Quote completed",
          description: enquiry
            ? `Purchase enquiry ${enquiry.enqNo} created as draft.`
            : "Purchase enquiry draft will be available from the quote view.",
        });
        if (enquiry?.id) {
          navigate(`${enquiryBase}/${enquiry.id}/edit`);
          return true;
        }
        return false;
      };

      // Drop only empty placeholder rows (e.g. extra "Add product" line).
      const rawItems = form.getFieldsValue(true).lineItems ?? [];
      const withoutBlanks = stripBlankLineItems(rawItems);
      if (rawItems.length !== withoutBlanks.length && withoutBlanks.length > 0) {
        form.setFieldsValue({ lineItems: withoutBlanks });
      }

      if (
        pricingMode === "total" &&
        (step === 1 || finish || createEnquiry)
      ) {
        if (productsTotal == null) {
          notify("error", {
            message: "Enter the total products amount",
            description: "One combined ex-GST total is required in One total mode.",
          });
          if (currentStep !== 1) setWizardStep(1);
          closePdfPreviewWindow(previewWindow);
          return;
        }
        applyProductsTotal({ notifyUser: false });
      }

      await form.validateFields(
        finish || createEnquiry
          ? getFieldsThroughStep(3)
          : getStepValidateFields(step),
      );

      const values = form.getFieldsValue(true);

      if (step === 1 || finish || createEnquiry) {
        const filled = stripBlankLineItems(values.lineItems).filter(
          isFilledLineItem,
        );
        if (filled.length < 1) {
          notify("error", {
            message: "Add at least one product",
            description: gstEnabled
              ? "Complete description, quantity, price, and GST."
              : "Complete description, quantity, and price.",
          });
          if (currentStep !== 1) setWizardStep(1);
          closePdfPreviewWindow(previewWindow);
          return;
        }
      }

      // Edit: only PATCH line items from Products / Review steps (avoids wiping lines from step 0).
      const includeLineItems = isEdit
        ? currentStep >= 1 || finish || createEnquiry
        : step >= 1 || finish || createEnquiry;
      const columnOpts = { gstEnabled, showDiscount, defaultUom };
      const payload = buildQuotationPayload(values, {
        isEdit,
        includeLineItems,
        ...columnOpts,
      });
      payload.pricingMode = pricingMode === "total" ? "TOTAL" : "PER_LINE";
      payload.showUom = true;
      payload.combinedProductTotal =
        pricingMode === "total" && productsTotal != null
          ? Number(productsTotal)
          : null;
      if (isEdit && (latestUpdatedAtRef.current || quotation?.updatedAt)) {
        payload.expectedUpdatedAt = latestUpdatedAtRef.current || quotation.updatedAt;
      }

      const mapBuybacksPayload = (items) =>
        items.map((b) => ({
          productId: b.productId || null,
          productName: (b.productName || "").trim(),
          sku: b.sku ? String(b.sku).trim() : null,
          quantity: Number(b.quantity ?? 1),
          totalCost: Number(b.totalCost ?? 0),
          remarks: b.remarks ? String(b.remarks).trim() : null,
        }));

      if (includeLineItems && buybacks.some((b) => !(b.productName || "").trim())) {
        notify("error", {
          message: "Buyback product name required",
          description: "Enter a product name for every buyback item.",
        });
        if (currentStep !== 1) setWizardStep(1);
        closePdfPreviewWindow(previewWindow);
        return;
      }

      if (
        includeLineItems &&
        (!isEdit ||
          quotation?.status === "DRAFT" ||
          quotation?.status === "SENT" ||
          quotation?.status === "COMPLETED")
      ) {
        payload.buybacks = mapBuybacksPayload(buybacks);
      }

      if (!isEdit) {
        payload.lineItems =
          step >= 1 || finish || createEnquiry
            ? mapLineItemsPayload(values, columnOpts)
            : [];
        if (!payload.branchId) {
          payload.branchId = createBranchId || undefined;
        }
        const created = await createQuotation(payload).unwrap();
        const createdId = created.data.id;
        if (createEnquiry) {
          const completedRes = await updateQuotation({
            id: createdId,
            status: "SENT",
            lineItems: mapLineItemsPayload(values, columnOpts),
            buybacks: mapBuybacksPayload(buybacks),
          }).unwrap();
          if (navigateAfterComplete(completedRes?.data)) return;
          navigate(`${base}/${createdId}`);
          return;
        }
        if (finish) {
          await updateQuotation({
            id: createdId,
            status: "SENT",
            lineItems: mapLineItemsPayload(values, columnOpts),
            buybacks: mapBuybacksPayload(buybacks),
          }).unwrap();
          notify("success", { message: "Quote completed" });
          navigate(`${base}/${createdId}`);
          return;
        }
        if (preview) {
          await openPdfPreview(createdId, previewWindow);
          notify("success", { message: "PDF preview opened" });
          navigate(`${base}/${createdId}/edit?step=1`, { replace: true });
          return;
        }
        notify("success", { message: "Draft saved" });
        navigate(`${base}/${createdId}/edit?step=${step + 1}`, {
          replace: true,
        });
        return;
      }

      if (createEnquiry || finish) {
        payload.status = "SENT";
      }

      const updatedRes = await updateQuotation({ id, ...payload }).unwrap();
      latestUpdatedAtRef.current = updatedRes?.data?.updatedAt ?? latestUpdatedAtRef.current;

      if (createEnquiry) {
        if (navigateAfterComplete(updatedRes?.data)) return;
        navigate(`${base}/${id}`);
        return;
      }

      if (finish) {
        notify("success", { message: "Quote completed" });
        navigate(`${base}/${id}`);
        return;
      }

      if (preview) {
        await openPdfPreview(id, previewWindow);
        notify("success", { message: "PDF preview opened" });
        return;
      }

      notify("success", { message: "Quotation updated" });
      if (!stay) {
        setWizardStep(Math.min(step + 1, 3));
      }
    } catch (err) {
      if (err?.errorFields) {
        closePdfPreviewWindow(previewWindow);
        const first = err.errorFields[0]?.name?.[0];
        if (
          (finish || createEnquiry) &&
          first &&
          ["customerId", "status", "issueDate", "validUntil", "billingCompanyName", "billingAddress", "billingCity", "billingState"].includes(
            first,
          )
        ) {
          setWizardStep(0);
        } else if (
          (finish || createEnquiry) &&
          (first === "lineItems" || String(first).startsWith("lineItems"))
        ) {
          setWizardStep(1);
        } else if (
          (finish || createEnquiry) &&
          ["fromName", "fromTitle", "fromPhone", "fromEmail", "notes", "terms"].includes(
            first,
          )
        ) {
          setWizardStep(2);
        }
        return;
      }
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
      closePdfPreviewWindow(previewWindow);
    } finally {
      savingRef.current = false;
    }
  };

  const onBack = () => {
    if (currentStep <= 0) return;
    setWizardStep(currentStep - 1);
  };

  if (isEdit && loadingQuotation) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Quotation"
          subtitle="Loading..."
          roleTag="Sales"
          backPath={base}
        >
          <div style={{ textAlign: "center", padding: 48 }}>
            <Spin size="large" />
          </div>
        </PageShell>
      </AppLayout>
    );
  }

  const isLastStep = currentStep === 3;
  const gstModeChanged = Boolean(
    isEdit && quotation && !loadingQuotation && gstEnabled !== (quotation.gstEnabled !== false),
  );
  const showPricingSidebar = currentStep === 1;
  const canCreateEnquiry = can(MODULE.PURCHASE_ENQUIRY, "create");
  const showCreateEnquiryAction =
    isLastStep &&
    canSaveUnlocked &&
    canCreateEnquiry &&
    (!isEdit || quotation?.status === "DRAFT");
  const showPreviewAction = currentStep === 1 && canSaveUnlocked;

  return (
    <AppLayout>
      <PageShell
        title={isEdit ? "Edit Quotation" : "New Quotation"}
        subtitle={
          isEdit
            ? quotation?.quoteNo || "Update quote details"
            : "Save each step as you go"
        }
        roleTag="Sales"
        backPath={base}
        extra={<Button onClick={onCancel}>Cancel</Button>}
      >
        <QuotationModuleShell>
          <div ref={formShellRef} />
          {!isEdit && <BranchCreateBanner />}
          {!canSave && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message={
                isEdit
                  ? "You do not have permission to edit quotations."
                  : "You do not have permission to create quotations."
              }
            />
          )}
          {quoteLocked && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={`This quotation is ${formatQuotationStatusLabel(quotation.status)} and cannot be edited. Duplicate it to create a new draft.`}
              action={
                <Button
                  size="small"
                  onClick={() => navigate(`${base}/${id}`)}
                >
                  View quotation
                </Button>
              }
            />
          )}
          {isEdit && !quoteLocked && hasPendingApproval && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="This quotation had a pending approval request. Saving will clear it so you can continue editing."
            />
          )}
          {isEdit &&
            !quoteLocked &&
            quotation?.status === "ACCEPTED" && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Approved — still editable until converted to a purchase order."
              />
            )}
          {isEdit &&
            !quoteLocked &&
            quotation?.status === "EXPIRED" && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Expired — still editable. Extend Valid until to today or later and save: status returns to Sent (or Draft) automatically."
              />
            )}

          {isEdit && <QuotationEditHeader quotation={quotation} />}

          <ConfigProvider
            theme={{
              token: { colorPrimary: Q.brand },
              components: {
                Steps: { colorPrimary: Q.brand },
              },
            }}
          >
            <Steps
              current={currentStep}
              items={WIZARD_STEPS}
              style={{ marginBottom: 24 }}
              responsive
              onChange={async (targetStep) => {
                // Before first save, stay on step 0 until Save & continue.
                if (!isEdit) return;
                if (targetStep === currentStep) return;
                // Backward jumps are free; forward jumps require prior steps valid.
                if (targetStep > currentStep) {
                  try {
                    const fields = [];
                    for (let s = 0; s < targetStep; s += 1) {
                      fields.push(...getStepValidateFields(s));
                    }
                    await form.validateFields([...new Set(fields)]);
                  } catch {
                    notify("error", {
                      message: "Complete the current step before continuing",
                    });
                    return;
                  }
                }
                setWizardStep(targetStep);
              }}
            />
          </ConfigProvider>

          <Form
            form={form}
            layout="vertical"
            size="large"
            disabled={!canSaveUnlocked}
            initialValues={{
              status: "DRAFT",
              issueDate: dayjs(),
              validUntil: dayjs().add(defaultValidityDays, "day"),
              shippingSameAsBilling: true,
              termsCategory: "GENERAL",
              terms: "",
              gstEnabled: true,
              showSkuHsn: false,
              showUom: true,
              showDiscount: false,
              branchId: createBranchId || undefined,
              lineItems: [
                createEmptyLineItem({
                  uom: DEFAULT_UOM,
                  gstRate: defaultGstRate,
                }),
              ],
              fromName: "",
              fromTitle: "",
              fromPhone: "",
              fromEmail: "",
            }}
          >
            <div style={{ display: currentStep === 0 ? "block" : "none" }}>
              <FormSection
                title="Quotation details"
                icon={<FileTextOutlined style={{ color: Q.brand }} />}
              >
                <QuotationDetailsSection
                  form={form}
                  branches={branches}
                  currentBranch={quotation?.branch}
                  initialCustomer={quotation?.customer}
                  selectedCustomer={selectedCustomer}
                  onCustomerSelect={(_id, customer) =>
                    setSelectedCustomer(customer)
                  }
                  currentStatus={quotation?.status || "DRAFT"}
                  statusDisabled={!isEdit}
                  sentAt={quotation?.sentAt ?? null}
                  statusHistory={quotation?.statusHistory ?? null}
                />
              </FormSection>

              <FormSection
                title="Billing & shipping"
                icon={<EnvironmentOutlined style={{ color: Q.brand }} />}
              >
                <QuotationAddressSection
                  form={form}
                  isInterState={isInterState}
                  gstEnabled={gstEnabled}
                />
              </FormSection>
            </div>

            <div style={{ display: currentStep === 1 ? "block" : "none" }}>
              <Row gutter={[16, 16]}>
                <Col xs={24} lg={showPricingSidebar ? 16 : 24}>
                  <FormSection
                    title="Products"
                    icon={<ShoppingOutlined style={{ color: Q.brand }} />}
                  >
                    <Row
                      gutter={[12, 8]}
                      align="middle"
                      style={{
                        margin: "0 0 12px",
                        padding: "12px 14px",
                        background: Q.bg,
                        border: `1px solid ${Q.border}`,
                        borderRadius: Q.radius,
                      }}
                    >
                      <Col xs={24} md={9} lg={8}>
                        <Text
                          type="secondary"
                          style={{ display: "block", marginBottom: 6, fontSize: 12 }}
                        >
                          Pricing method
                        </Text>
                        <Segmented
                          block
                          value={pricingMode}
                          onChange={setPricingMode}
                          options={[
                            { label: "Each product", value: "per-line" },
                            { label: "One total", value: "total" },
                          ]}
                          disabled={!canSaveUnlocked}
                        />
                      </Col>
                      {pricingMode === "total" ? (
                        <Col xs={24} md={15} lg={16}>
                          <Row gutter={[12, 0]} align="bottom">
                            <Col xs={24} sm={14}>
                              <Form.Item
                                label="All products total (ex-GST)"
                                extra="Allocated by quantity"
                                style={{ marginBottom: 0 }}
                              >
                                <InputNumber
                                  min={0}
                                  step={100}
                                  value={productsTotal}
                                  onChange={setProductsTotal}
                                  size="large"
                                  style={{ width: "100%" }}
                                  placeholder="Enter one total"
                                  formatter={(value) =>
                                    value != null && value !== ""
                                      ? `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                                      : ""
                                  }
                                  parser={(value) => value?.replace(/,/g, "") ?? ""}
                                />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={10}>
                              <Button
                                block
                                type="primary"
                                icon={<CalculatorOutlined />}
                                onClick={() => applyProductsTotal()}
                                disabled={!canSaveUnlocked || productsTotal == null}
                                style={{ marginTop: 24 }}
                              >
                                Apply total
                              </Button>
                            </Col>
                          </Row>
                        </Col>
                      ) : (
                        <Col xs={24} md={15} lg={16}>
                          <div
                            style={{
                              minHeight: 40,
                              display: "flex",
                              alignItems: "center",
                              color: Q.muted,
                              fontSize: 12,
                            }}
                          >
                            Enter the price on each product row.
                          </div>
                        </Col>
                      )}
                    </Row>
                    <Space wrap size={[12, 8]} style={{ marginBottom: 12 }}>
                      <Text type="secondary">Show on quote / PDF</Text>
                      <Tooltip title="Show SKU or HSN on the customer quotation">
                        <Form.Item name="showSkuHsn" valuePropName="checked" noStyle>
                          <Switch
                            checkedChildren="SKU / HSN"
                            unCheckedChildren="SKU / HSN"
                            disabled={!canSaveUnlocked}
                            aria-label="Show SKU or HSN"
                          />
                        </Form.Item>
                      </Tooltip>
                      {/* showUom: from quotation / Quotation Settings (no per-quote toggle) */}
                      <Form.Item name="showUom" valuePropName="checked" hidden>
                        <Switch />
                      </Form.Item>
                      <Tooltip title="Show discount and apply discount values to totals">
                        <Form.Item name="showDiscount" valuePropName="checked" noStyle>
                          <Switch
                            checkedChildren="Disc."
                            unCheckedChildren="Disc."
                            disabled={!canSaveUnlocked}
                            aria-label="Show discount"
                          />
                        </Form.Item>
                      </Tooltip>
                      <Tooltip title="Apply GST to this quotation. Changing the setting recalculates its tax and total.">
                        <Form.Item name="gstEnabled" valuePropName="checked" noStyle>
                          <Switch
                            checkedChildren="GST"
                            unCheckedChildren="GST"
                            disabled={!canSaveUnlocked}
                            aria-label="Enable GST"
                          />
                        </Form.Item>
                      </Tooltip>
                    </Space>
                    {gstModeChanged ? (
                      <Alert
                        type="warning"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message="Changing GST recalculates this quotation's tax and total. Review and resend the revised quotation if it was already shared."
                      />
                    ) : null}
                    <Form.List
                      key={`quote-lines-${lineListEpoch}`}
                      name="lineItems"
                      rules={[
                        {
                          validator: async (_, items) => {
                            if (currentStep !== 1 && currentStep !== 3) {
                              return Promise.resolve();
                            }
                            const filled = (items ?? []).filter(isFilledLineItem);
                            if (filled.length < 1) {
                              return Promise.reject(
                                new Error("Add at least one product line"),
                              );
                            }
                            return Promise.resolve();
                          },
                        },
                      ]}
                    >
                      {(fields, { add, remove }, { errors }) => {
                        const undoKey = "quotation-line-undo";

                        const removeLineWithUndo = (fieldName) => {
                          const items = form.getFieldValue("lineItems") ?? [];
                          const snapshot = cloneSnapshot(items[fieldName]);
                          if (!snapshot) {
                            remove(fieldName);
                            return;
                          }
                          const insertIndex = fieldName;
                          remove(fieldName);
                          showUndo({
                            key: undoKey,
                            content: `Removed “${quoteLineLabel(snapshot)}”`,
                            onUndo: () => add(snapshot, insertIndex),
                          });
                        };

                        const moveLineWithUndo = (from, to) => {
                          const before = cloneSnapshot(
                            form.getFieldValue("lineItems") ?? [],
                          );
                          if (!reorderLineItems(form, from, to)) return;
                          // Remount list from the post-reorder snapshot (do not use
                          // Form.List move() — product search labels desync).
                          pendingLineItemsRef.current = cloneSnapshot(
                            form.getFieldValue("lineItems") ?? [],
                          );
                          setLineListEpoch((e) => e + 1);
                          showUndo({
                            key: undoKey,
                            content: `Moved line ${from + 1} → ${to + 1}`,
                            onUndo: () => {
                              pendingLineItemsRef.current = before;
                              form.setFieldsValue({ lineItems: before });
                              setLineListEpoch((e) => e + 1);
                            },
                          });
                        };

                          const clearDragState = () => {
                            setDragIndex(null);
                            setDragOverIndex(null);
                          };

                          const handleDragStart = (index) => (e) => {
                            setDragIndex(index);
                            if (e.dataTransfer) {
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", String(index));
                            }
                          };

                          const handleDragOver = (index) => (e) => {
                            if (dragIndex === null) return;
                            e.preventDefault();
                            if (e.dataTransfer) {
                              e.dataTransfer.dropEffect = "move";
                            }
                            if (dragOverIndex !== index) {
                              setDragOverIndex(index);
                            }
                          };

                          const handleDragLeave = (index) => (e) => {
                            if (e.currentTarget.contains(e.relatedTarget)) return;
                            if (dragOverIndex === index) {
                              setDragOverIndex(null);
                            }
                          };

                          const handleDrop = (targetIndex) => (e) => {
                            e.preventDefault();
                            const rawFrom =
                              dragIndex ??
                              Number.parseInt(
                                e.dataTransfer?.getData("text/plain") ?? "",
                                10,
                              );
                            clearDragState();
                            if (
                              Number.isInteger(rawFrom) &&
                              rawFrom >= 0 &&
                              rawFrom !== targetIndex
                            ) {
                              moveLineWithUndo(rawFrom, targetIndex);
                            }
                          };

                          return (
                        <>
                          {edgeScrollDir && (
                            <div
                              aria-hidden="true"
                              style={{
                                position: "fixed",
                                left: 0,
                                right: 0,
                                ...(edgeScrollDir === "up"
                                  ? { top: 0 }
                                  : { bottom: 0 }),
                                height: 28,
                                pointerEvents: "none",
                                zIndex: 1050,
                                background:
                                  edgeScrollDir === "up"
                                    ? "linear-gradient(to bottom, rgba(22, 119, 255, 0.14), rgba(22, 119, 255, 0))"
                                    : "linear-gradient(to top, rgba(22, 119, 255, 0.14), rgba(22, 119, 255, 0))",
                              }}
                            />
                          )}
                          {fields.length > 1 && !reorderHintDismissed && (
                            <div
                              role="note"
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                padding: "6px 10px",
                                marginBottom: 10,
                                borderRadius: Q.radiusSm,
                                background: "#f7f9fc",
                                border: `1px solid ${Q.border}`,
                                fontSize: 12,
                                color: "#595959",
                              }}
                            >
                              <span>
                                Tip: Drag the grip handle to reorder on desktop, or use the ↑ / ↓ buttons on touch and keyboard.
                              </span>
                              <Button
                                type="text"
                                size="small"
                                htmlType="button"
                                onClick={dismissReorderHint}
                                aria-label="Dismiss reorder tip"
                                style={{
                                  flexShrink: 0,
                                  color: "#8c8c8c",
                                  padding: "0 4px",
                                  height: 22,
                                }}
                              >
                                ×
                              </Button>
                            </div>
                          )}
                          {fields.map(({ key, name, ...restField }, index) => (
                            <LineItemRow
                              key={`${lineListEpoch}-${key}`}
                              name={name}
                              restField={restField}
                              serialNo={index + 1}
                              canRemove={fields.length > 1}
                              canMoveUp={index > 0}
                              canMoveDown={index < fields.length - 1}
                              onMoveUp={() =>
                                moveLineWithUndo(index, index - 1)
                              }
                              onMoveDown={() =>
                                moveLineWithUndo(index, index + 1)
                              }
                              canDrag={fields.length > 1}
                              isDragging={dragIndex === index}
                              isDragOver={
                                dragOverIndex === index && dragIndex !== index
                              }
                              onDragStart={handleDragStart(index)}
                              onDragOver={handleDragOver(index)}
                              onDragLeave={handleDragLeave(index)}
                              onDrop={handleDrop(index)}
                              onDragEnd={clearDragState}
                              defaultUom={defaultUom}
                              defaultWarrantyMonths={defaultWarrantyMonths}
                              gstEnabled={gstEnabled}
                              showSkuHsn={showSkuHsn}
                              showUom={showUom}
                              showDiscount={showDiscount}
                              singleTotalPricing={pricingMode === "total"}
                              canViewSourcingNotes={perms.canEdit}
                              canSyncCatalogPurchasePrice={perms.canEdit}
                              excludeQuotationId={quotation?.id}
                              onRemove={() => removeLineWithUndo(name)}
                            />
                          ))}
                          <Divider style={{ margin: "12px 0" }} />
                          <Row
                            justify="space-between"
                            align="middle"
                            gutter={[12, 12]}
                          >
                            <Col>
                              <Space wrap size={8}>
                                <Button
                                  type="dashed"
                                  size="large"
                                  onClick={() =>
                                    add(
                                      createEmptyLineItem({
                                        uom: defaultUom || DEFAULT_UOM,
                                        gstRate: defaultGstRate,
                                        warrantyMonths: defaultWarrantyMonths,
                                      }),
                                    )
                                  }
                                  icon={<PlusOutlined />}
                                >
                                  Add product
                                </Button>
                                {!(isEdit && quotation?.status && quotation.status !== "DRAFT" && quotation.status !== "SENT" && quotation.status !== "COMPLETED") && (
                                  <Button
                                    type="dashed"
                                    size="large"
                                    onClick={() =>
                                      setBuybacks((prev) => [
                                        ...prev,
                                        createEmptyBuybackItem(),
                                      ])
                                    }
                                    icon={<PlusOutlined />}
                                    aria-label="Add buyback item"
                                  >
                                    Add buyback
                                  </Button>
                                )}
                              </Space>
                            </Col>
                            <Col>
                              <Space direction="vertical" align="end" size={0}>
                                <Text type="secondary">
                                  {pricingMode === "total"
                                    ? gstEnabled
                                      ? "All products total (ex-GST)"
                                      : "All products total"
                                    : gstEnabled
                                      ? "Quote subtotal (ex-GST)"
                                      : "Quote subtotal"}
                                </Text>
                                <Text strong style={{ fontSize: 16 }}>
                                  {formatQuotationCurrency(
                                    pricingTotals.taxableAmount,
                                  )}
                                </Text>
                              </Space>
                            </Col>
                          </Row>
                          <Form.ErrorList errors={errors} />
                        </>
                        );
                      }}
                    </Form.List>
                    <BuybackSection
                      buybacks={buybacks}
                      onChange={setBuybacks}
                      disabled={Boolean(isEdit && quotation?.status && quotation.status !== "DRAFT" && quotation.status !== "SENT" && quotation.status !== "COMPLETED")}
                    />
                  </FormSection>
                </Col>
                {showPricingSidebar ? (
                  <Col xs={24} lg={8}>
                    <PricingSummary
                      totals={pricingTotals}
                      buybackTotal={buybacks.reduce((s, b) => s + Math.abs(Number(b.totalCost) || 0), 0)}
                      isInterState={isInterState}
                      gstEnabled={gstEnabled}
                      sticky
                    />
                  </Col>
                ) : null}
              </Row>
            </div>

            <div style={{ display: currentStep === 2 ? "block" : "none" }}>
              <FormSection
                title="Subject & terms"
                icon={<ProfileOutlined style={{ color: Q.brand }} />}
              >
                <QuotationTermsSection form={form} settings={settings} />
              </FormSection>

              <FormSection
                title="From / sign-off"
                icon={<UserOutlined style={{ color: Q.brand }} />}
              >
                <QuotationFromSection
                  required={fromRequired}
                  showAutofill
                  onAutofill={applyFromProfileDefaults}
                  companyName={companyName}
                />
              </FormSection>
            </div>

            <div style={{ display: currentStep === 3 ? "block" : "none" }}>
              <ReviewStep
                customer={selectedCustomer || quotation?.customer}
                totals={pricingTotals}
                buybackTotal={buybacks.reduce((s, b) => s + Math.abs(Number(b.totalCost) || 0), 0)}
                isInterState={isInterState}
                gstEnabled={gstEnabled}
              />
            </div>

            <FormActionBar
              onCancel={onCancel}
              onBack={onBack}
              showBack={currentStep > 0}
              onPrimary={() =>
                isEdit
                  ? saveCurrentStep({ stay: true })
                  : saveCurrentStep({ finish: isLastStep })
              }
              primaryLabel={
                isEdit
                  ? "Save Changes"
                  : isLastStep
                    ? "Save & complete"
                    : "Save & continue"
              }
              onSecondary={
                isEdit
                  ? () => saveCurrentStep({ finish: isLastStep })
                  : undefined
              }
              secondaryLabel={
                isEdit
                  ? isLastStep
                    ? "Save & complete"
                    : "Save & continue"
                  : undefined
              }
              onTertiary={
                showPreviewAction
                  ? () => saveCurrentStep({ preview: true })
                  : showCreateEnquiryAction
                  ? () => saveCurrentStep({ createEnquiry: true })
                  : undefined
              }
              tertiaryLabel={
                showPreviewAction
                  ? "Preview"
                  : showCreateEnquiryAction
                  ? "Create Purchase Enquiry"
                  : undefined
              }
              loading={saving || previewingPdf}
              disabled={!canSaveUnlocked}
            />
          </Form>
        </QuotationModuleShell>
      </PageShell>
    </AppLayout>
  );
}
