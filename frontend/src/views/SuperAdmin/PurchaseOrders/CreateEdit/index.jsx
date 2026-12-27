import React, { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import {
  Form,
  Input,
  InputNumber,
  DatePicker,
  Row,
  Col,
  Button,
  Space,
  Card,
  Typography,
  Divider,
  Select,
  Alert,
  Checkbox,
  Switch,
  Tooltip,
} from "antd";
import { PlusOutlined, DeleteOutlined } from "@ant-design/icons";
import LineReorderButtons from "@components/LineReorderButtons";
import { useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import dayjs from "dayjs";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import BranchCreateBanner from "@components/BranchCreateBanner";
import {
  useGetPurchaseOrderByIdQuery,
  useCreatePurchaseOrderMutation,
  useUpdatePurchaseOrderMutation,
  useGetPurchaseOrderTermsSettingsQuery,
} from "@redux/api/purchaseOrderApi";
import PurchaseOrderTermsSection from "./PurchaseOrderTermsSection";
import { useGetQuotationSettingsQuery } from "@redux/api/quotationApi";
import VendorSelect from "../VendorSelect";
import UomSelect from "@components/UomSelect";
import { uomFieldRules, DEFAULT_UOM } from "@constants/uom";
import { getGstStateName } from "../../Quotations/gstStateCodes";
import {
  computeLineTotal,
  computePoDraftTotals,
  createEmptyPoLineItem,
  PO_LINE_LIMITS,
  mapPoLineItemsPayload,
  formatPoCurrency,
  toPoDatePayload,
  isPoEditable,
} from "../purchaseOrderUtils";
import ProductLinePicker from "@components/ProductLinePicker";
import { poLineSkuHsnBlank } from "../purchaseOrderLineUtils";
import {
  applyProductToPoLine,
  SKU_HSN_LINE_MAX,
  productSelectLabel,
  reorderLineItems,
} from "@views/SuperAdmin/Inventory/productUtils";
import { cloneSnapshot } from "@utils/undoToast";
import { purchaseOrderBasePath } from "@helpers/portalPaths";

const { TextArea } = Input;
const { Text, Title } = Typography;
const BRAND = "var(--brand, #701a40)";
const PO_DRAFT_KEY = "raccasupportmi:po-form-draft";

function serializePoDraft(values) {
  return JSON.stringify({
    ...values,
    issueDate: values.issueDate
      ? dayjs(values.issueDate).format("YYYY-MM-DD")
      : undefined,
    validUntil: values.validUntil
      ? dayjs(values.validUntil).format("YYYY-MM-DD")
      : undefined,
  });
}

function parsePoDraft(raw) {
  const values = JSON.parse(raw);
  return {
    ...values,
    issueDate: values.issueDate ? dayjs(values.issueDate) : undefined,
    validUntil: values.validUntil ? dayjs(values.validUntil) : undefined,
  };
}

export default function PurchaseOrderCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const poBase = purchaseOrderBasePath(pathname);
  const poListPath = `${poBase}?tab=vendor`;
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const { branches, createBranchId } = useBranch();
  const [lineListEpoch, setLineListEpoch] = useState(0);
  const pendingLineItemsRef = useRef(null);
  const hydratedPoIdRef = useRef(null);

  const {
    data: response,
    isLoading: loadingPo,
    isError: poLoadError,
    error: poError,
  } = useGetPurchaseOrderByIdQuery(id, { skip: !isEdit });
  const [createPurchaseOrder, { isLoading: creating }] =
    useCreatePurchaseOrderMutation();
  const [updatePurchaseOrder, { isLoading: updating }] =
    useUpdatePurchaseOrderMutation();

  const po = response?.data;
  const poLocked = isEdit && po?.status && !isPoEditable(po.status);
  const lineItems = Form.useWatch("lineItems", form) ?? [];
  const branchId = Form.useWatch("branchId", form);
  const shippingSameAsBilling =
    Form.useWatch("shippingSameAsBilling", form) !== false;
  const billingCompanyName = Form.useWatch("billingCompanyName", form);
  const billingAddress = Form.useWatch("billingAddress", form);
  const billingCity = Form.useWatch("billingCity", form);
  const billingState = Form.useWatch("billingState", form);
  const billingPincode = Form.useWatch("billingPincode", form);
  const billingGstNumber = Form.useWatch("billingGstNumber", form);
  const gstEnabled = Form.useWatch("gstEnabled", form) !== false;
  const showDiscount = Form.useWatch("showDiscount", form) === true;
  const appliedBranchRef = useRef(null);
  const signatoryPrefilledRef = useRef(false);
  const authUser = useSelector((state) => state.auth?.user);
  const { data: settingsRes } = useGetQuotationSettingsQuery();
  const { data: poTermsRes } = useGetPurchaseOrderTermsSettingsQuery();
  const poTermsSettings = poTermsRes?.data;
  const termsPrefilledRef = useRef(false);

  useEffect(() => {
    if (isEdit || termsPrefilledRef.current) return;
    if (!poTermsSettings) return;
    termsPrefilledRef.current = true;
    const currentTerms = form.getFieldValue("terms");
    const currentCat = form.getFieldValue("termsCategory");
    form.setFieldsValue({
      termsCategory: currentCat || "GENERAL",
      terms:
        currentTerms !== undefined && currentTerms !== null
          ? currentTerms
          : poTermsSettings.poDefaultTerms || "",
    });
  }, [isEdit, poTermsSettings, form]);
  const settings = settingsRes?.data;
  const billingAddressPreview = [
    billingCompanyName,
    billingAddress,
    [billingCity, billingState, billingPincode].filter(Boolean).join(", "),
  ]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean);

  useEffect(() => {
    if (!pendingLineItemsRef.current) return;
    form.setFieldsValue({ lineItems: pendingLineItemsRef.current });
    pendingLineItemsRef.current = null;
  }, [lineListEpoch, form]);

  useEffect(() => {
    if (isEdit || signatoryPrefilledRef.current) return;
    if (!settings && !authUser) return;
    signatoryPrefilledRef.current = true;
    form.setFieldsValue({
      fromName: settings?.signatoryName?.trim() || authUser?.name?.trim() || undefined,
      fromTitle: settings?.signatoryTitle?.trim() || authUser?.designation?.trim() || undefined,
      fromPhone: authUser?.phone?.trim() || settings?.companyPhone?.trim() || undefined,
      fromEmail: authUser?.email?.trim() || settings?.companyEmail?.trim() || undefined,
    });
  }, [isEdit, settings, authUser, form]);

  useEffect(() => {
    if (!isEdit || !po) return;
    const fallbackSignatory = {
      fromName: settings?.signatoryName?.trim() || authUser?.name?.trim(),
      fromTitle:
        settings?.signatoryTitle?.trim() || authUser?.designation?.trim(),
      fromPhone: authUser?.phone?.trim() || settings?.companyPhone?.trim(),
      fromEmail: authUser?.email?.trim() || settings?.companyEmail?.trim(),
    };
    const current = form.getFieldsValue(Object.keys(fallbackSignatory));
    const missingFallbacks = Object.fromEntries(
      Object.entries(fallbackSignatory).filter(
        ([field, fallback]) =>
          !po[field] && !current[field]?.trim() && fallback,
      ),
    );
    if (Object.keys(missingFallbacks).length) {
      form.setFieldsValue(missingFallbacks);
    }
  }, [isEdit, po, settings, authUser, form]);

  useEffect(() => {
    if (!po) return;
    if (hydratedPoIdRef.current === po.id) return;
    hydratedPoIdRef.current = po.id;
    form.setFieldsValue({
      vendorId: po.vendorId,
      branchId: po.branchId,
      issueDate: po.issueDate ? dayjs(po.issueDate) : undefined,
      validUntil: po.validUntil ? dayjs(po.validUntil) : undefined,
      gstEnabled: po.gstEnabled !== false,
      showSkuHsn: po.showSkuHsn === true,
      showDiscount: po.showDiscount === true,
      termsCategory: po.termsCategory ?? null,
      terms: po.terms ?? "",
      notes: po.notes,
      fromName: po.fromName ?? undefined,
      fromTitle: po.fromTitle ?? undefined,
      fromPhone: po.fromPhone ?? undefined,
      fromEmail: po.fromEmail ?? undefined,
      billingCompanyName: po.billingCompanyName,
      billingContactName: po.billingContactName,
      billingPhone: po.billingPhone,
      billingAddress: po.billingAddress,
      billingCity: po.billingCity,
      billingState: po.billingState,
      billingPincode: po.billingPincode,
      billingGstNumber: po.sellerGstin ?? po.billingGstNumber,
      shippingSameAsBilling: po.shippingSameAsBilling !== false,
      shippingCompanyName: po.shippingCompanyName,
      shippingAddress: po.shippingAddress,
      shippingCity: po.shippingCity,
      shippingState: po.shippingState,
      shippingPincode: po.shippingPincode,
      lineItems: po.lineItems?.length
        ? po.lineItems.map((li) => {
            const code = poLineSkuHsnBlank(li, SKU_HSN_LINE_MAX);
            return {
              productId: li.productId ?? null,
              productLabel: li.product
                ? productSelectLabel(li.product)
                : null,
              description: li.description,
              sku: code,
              uom: li.uom,
              hsnSac: code,
              quantity: Number(li.quantity),
              unitPrice: Number(li.unitPrice),
              discountPercent: Number(li.discountPercent) || 0,
              gstRate: Number(li.gstRate) || 0,
            };
          })
        : [createEmptyPoLineItem()],
    });
    pendingLineItemsRef.current = form.getFieldValue("lineItems");
    setLineListEpoch((e) => e + 1);
  }, [po, form]);

  useEffect(() => {
    if (isEdit && !po) return;

    if (!branchId) {
      appliedBranchRef.current = null;
      return;
    }
    const branch = branches.find((b) => b.id === branchId);
    if (!branch) return;

    // Keep saved delivery address when opening an existing PO.
    if (isEdit && po?.branchId && appliedBranchRef.current == null) {
      appliedBranchRef.current = po.branchId;
      return;
    }

    const gstin = branch.gstin?.trim() || settings?.companyGstin?.trim() || "";
    const companyName =
      settings?.companyName?.trim() || branch.name || undefined;
    const alreadyFilled = appliedBranchRef.current === branchId;
    if (alreadyFilled) {
      if (!isEdit) {
        const patch = {};
        if (companyName && !form.getFieldValue("billingCompanyName")) {
          patch.billingCompanyName = companyName;
        }
        if (gstin && !form.getFieldValue("billingGstNumber")) {
          patch.billingGstNumber = gstin;
          patch.billingState =
            branch.state || getGstStateName(gstin.slice(0, 2)) || undefined;
        }
        if (Object.keys(patch).length) form.setFieldsValue(patch);
      }
      return;
    }

    appliedBranchRef.current = branchId;
    form.setFieldsValue({
      billingCompanyName: companyName,
      billingPhone: branch.phone || undefined,
      billingAddress: branch.address || undefined,
      billingCity: branch.city || undefined,
      billingState:
        branch.state || getGstStateName(gstin.slice(0, 2)) || undefined,
      billingPincode: branch.pincode || undefined,
      billingGstNumber: gstin || undefined,
    });
  }, [branchId, branches, form, isEdit, po, settings]);

  useEffect(() => {
    const gstin = String(billingGstNumber ?? "").trim();
    const state = getGstStateName(gstin.slice(0, 2));
    if (!state) return;
    if (form.getFieldValue("billingState") === state) return;
    form.setFieldValue("billingState", state);
  }, [billingGstNumber, form]);

  // Restore draft + vendor selected after creating a vendor on another page
  useEffect(() => {
    if (isEdit) return;

    const draftRaw = sessionStorage.getItem(PO_DRAFT_KEY);
    if (draftRaw) {
      try {
        const parsed = parsePoDraft(draftRaw);
        form.setFieldsValue(parsed);
        if (parsed.branchId) appliedBranchRef.current = parsed.branchId;
      } catch {
        /* ignore bad draft */
      }
      sessionStorage.removeItem(PO_DRAFT_KEY);
    }

    const vendorId = searchParams.get("vendorId");
    if (vendorId) {
      form.setFieldsValue({ vendorId });
      const next = new URLSearchParams(searchParams);
      next.delete("vendorId");
      setSearchParams(next, { replace: true });
    }
    // Only on mount / when return query changes — not when editing an existing PO
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  const saveDraftBeforeVendorCreate = () => {
    try {
      sessionStorage.setItem(
        PO_DRAFT_KEY,
        serializePoDraft(form.getFieldsValue(true)),
      );
    } catch {
      /* ignore quota errors */
    }
  };

  const totals = computePoDraftTotals(lineItems, { gstEnabled, showDiscount });

  const onFinish = async (values) => {
    const lineItemsPayload = mapPoLineItemsPayload(values.lineItems);
    if (!lineItemsPayload.length) {
      notify("error", {
        message: "Add at least one line item",
        description: "Each line needs a description, quantity, and unit price.",
      });
      return;
    }

    try {
      const payload = {
        vendorId: values.vendorId,
        branchId: values.branchId || createBranchId || undefined,
        gstEnabled: values.gstEnabled !== false,
        showSkuHsn: values.showSkuHsn === true,
        showDiscount: values.showDiscount === true,
        issueDate: toPoDatePayload(values.issueDate),
        validUntil: toPoDatePayload(values.validUntil),
        termsCategory: (() => {
          if (values.termsCategory) return values.termsCategory;
          if (!isEdit) return "GENERAL";
          const nextTerms = values.terms?.trim() || "";
          const prevTerms = po?.terms?.trim() || "";
          // Deliberate clear on a legacy PO must set a category so PDF fallback stays disabled.
          if (!nextTerms && prevTerms) return "GENERAL";
          return null;
        })(),
        terms: values.terms?.trim() || null,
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
        shippingCompanyName:
          values.shippingSameAsBilling === false
            ? values.shippingCompanyName?.trim() || "Racca Infotech Pvt. Ltd."
            : values.billingCompanyName?.trim() || "Racca Infotech Pvt. Ltd.",
        shippingAddress: values.shippingSameAsBilling === false
          ? values.shippingAddress?.trim() || null
          : null,
        shippingCity: values.shippingSameAsBilling === false
          ? values.shippingCity?.trim() || null
          : null,
        shippingState: values.shippingSameAsBilling === false
          ? values.shippingState?.trim() || null
          : null,
        shippingPincode: values.shippingSameAsBilling === false
          ? values.shippingPincode?.trim() || null
          : null,
        lineItems: lineItemsPayload,
      };

      if (isEdit) {
        await updatePurchaseOrder({ id, ...payload }).unwrap();
        notify("success", { message: "Purchase order updated" });
        navigate(`${poBase}/${id}`);
      } else {
        const created = await createPurchaseOrder(payload).unwrap();
        notify("success", { message: "Purchase order created" });
        navigate(`${poBase}/${created.data.id}`);
      }
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isEdit && loadingPo) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Purchase Order"
          subtitle="Loading..."
          roleTag="Purchase Orders"
          backPath={poListPath}
        >
          <PageLoading tip="Loading purchase order…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isEdit && (poLoadError || !po)) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Purchase Order"
          subtitle="Not found"
          roleTag="Purchase Orders"
          backPath={poListPath}
        >
          <PageEmpty
            title="Not found"
            description={
              Helpers.errorHandler(poError) ||
              "This purchase order could not be loaded."
            }
            actionLabel="Back to list"
            onAction={() => navigate(poListPath)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  if (poLocked) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Purchase Order"
          subtitle={po?.poNo}
          roleTag="Purchase Orders"
          backPath={`${poBase}/${id}`}
        >
          <Alert
            type="warning"
            showIcon
            message={`This purchase order is ${po.status} and cannot be edited.`}
            action={
              <Button
                type="primary"
                style={{ background: BRAND, borderColor: BRAND }}
                onClick={() => navigate(`${poBase}/${id}`)}
              >
                View purchase order
              </Button>
            }
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={isEdit ? "Edit Purchase Order" : "New Purchase Order"}
        subtitle={
          isEdit
            ? po?.status === "SENT"
              ? `${po?.poNo} · Submitted — changes update the open PO`
              : po?.poNo
            : "Raise a purchase order to a vendor"
        }
        roleTag="Purchase Orders"
        backPath={
          isEdit
            ? `${poBase}/${id}`
            : poListPath
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          disabled={poLocked}
          initialValues={{
            issueDate: dayjs(),
            validUntil: dayjs().add(15, "day"),
            branchId: isEdit ? undefined : createBranchId || undefined,
            gstEnabled: true,
            showSkuHsn: false,
            showDiscount: false,
            shippingSameAsBilling: true,
            lineItems: [createEmptyPoLineItem()],
          }}
        >
          {!isEdit && <BranchCreateBanner />}
          {isEdit && po?.status === "SENT" && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="This PO is already submitted. Saving updates the vendor order before it is approved."
            />
          )}
          <Card title="Vendor & Dates" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="vendorId"
                  label="Vendor"
                  rules={[{ required: true, message: "Select a vendor" }]}
                  extra="Need a new supplier? Use New to open the Vendors page."
                >
                  <VendorSelect onBeforeNavigate={saveDraftBeforeVendorCreate} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="branchId"
                  label="Branch"
                  extra="Company delivery address is filled from this branch"
                  rules={[{ required: true, message: "Select a branch" }]}
                >
                  <Select
                    placeholder="Select branch"
                    options={branches.map((b) => ({
                      value: b.id,
                      label: b.code ? `${b.name} (${b.code})` : b.name,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="issueDate"
                  label="Issue Date"
                  rules={[{ required: true, message: "Select issue date" }]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="validUntil"
                  label="Valid Until"
                  dependencies={["issueDate"]}
                  rules={[
                    { required: true, message: "Select validity date" },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        const issue = getFieldValue("issueDate");
                        if (
                          value &&
                          issue &&
                          dayjs(value).isBefore(dayjs(issue), "day")
                        ) {
                          return Promise.reject(
                            new Error("Valid until must be on or after issue date"),
                          );
                        }
                        return Promise.resolve();
                      },
                    }),
                  ]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={24} lg={12}>
              <Card
                title="Billing Address"
                extra={
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Selected branch
                  </Text>
                }
                style={{ borderRadius: 12, height: "100%" }}
                styles={{ body: { paddingTop: 12 } }}
              >
                <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                  Auto-filled from the selected branch. You can edit it for this PO.
                </Text>
                <Row gutter={12}>
                  <Col xs={24}>
                    <Form.Item name="billingCompanyName" label="Company Name">
                      <Input placeholder="Company name" />
                    </Form.Item>
                  </Col>
                  <Col xs={24}>
                    <Form.Item name="billingAddress" label="Street Address">
                      <TextArea rows={2} placeholder="Building, street, area" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Form.Item name="billingCity" label="City">
                      <Input placeholder="City" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Form.Item name="billingState" label="State">
                      <Input placeholder="State" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Form.Item name="billingPincode" label="PIN Code">
                      <Input placeholder="PIN code" maxLength={12} />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card
                title="Shipping Address"
                style={{ borderRadius: 12, height: "100%" }}
                styles={{ body: { paddingTop: 12 } }}
              >
                <Form.Item
                  name="shippingSameAsBilling"
                  valuePropName="checked"
                  style={{ marginBottom: 12 }}
                >
                  <Checkbox
                    onChange={(event) => {
                      if (event.target.checked) return;
                      const current = form.getFieldsValue();
                      form.setFieldsValue({
                        shippingCompanyName:
                          current.shippingCompanyName ||
                          "Racca Infotech Pvt. Ltd.",
                        shippingAddress:
                          current.shippingAddress ?? current.billingAddress,
                        shippingCity: current.shippingCity ?? current.billingCity,
                        shippingState:
                          current.shippingState ?? current.billingState,
                        shippingPincode:
                          current.shippingPincode ?? current.billingPincode,
                      });
                    }}
                  >
                    Shipping address same as billing address
                  </Checkbox>
                </Form.Item>
                {shippingSameAsBilling ? (
                  <Alert
                    type="info"
                    showIcon
                    message="Same as billing address"
                    description={
                      billingAddressPreview.length > 0 ? (
                        <div style={{ whiteSpace: "pre-line" }}>
                          {billingAddressPreview.join("\n")}
                        </div>
                      ) : (
                        "Billing address details have not been entered yet."
                      )
                    }
                  />
                ) : (
                  <>
                    <Form.Item
                      name="shippingCompanyName"
                      label="Company Name"
                      rules={[{ required: true, message: "Enter delivery company name" }]}
                    >
                      <Input
                        placeholder="Company name"
                        maxLength={200}
                        aria-label="Shipping company name"
                      />
                    </Form.Item>
                    <Text type="secondary" style={{ display: "block", marginTop: 4, marginBottom: 12 }}>
                      Enter a different delivery destination for this PO.
                    </Text>
                    <Row gutter={12}>
                      <Col xs={24}>
                        <Form.Item name="shippingAddress" label="Street Address">
                          <TextArea rows={2} placeholder="Building, street, area" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="shippingCity" label="City">
                          <Input placeholder="City" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="shippingState" label="State">
                          <Input placeholder="State" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="shippingPincode" label="PIN Code">
                          <Input placeholder="PIN code" maxLength={12} />
                        </Form.Item>
                      </Col>
                    </Row>
                  </>
                )}
              </Card>
            </Col>
          </Row>

          <Card title="Line Items" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Space wrap size={[16, 8]} style={{ marginBottom: 16 }}>
              <Text type="secondary">PO PDF options</Text>
              <Tooltip title="Show or hide the SKU / HSN column in the PO PDF. The field remains available for inventory receiving.">
                <Form.Item name="showSkuHsn" valuePropName="checked" noStyle>
                  <Switch
                    checkedChildren="SKU / HSN"
                    unCheckedChildren="SKU / HSN"
                    aria-label="Show SKU or HSN on purchase order PDF"
                  />
                </Form.Item>
              </Tooltip>
              <Tooltip title="Apply discount percentages to PO totals and show the discount column in the PDF.">
                <Form.Item name="showDiscount" valuePropName="checked" noStyle>
                  <Switch
                    checkedChildren="Discount"
                    unCheckedChildren="Discount"
                    aria-label="Apply discounts to purchase order"
                  />
                </Form.Item>
              </Tooltip>
              <Tooltip title="Apply GST to PO totals and show GST details in the PDF.">
                <Form.Item name="gstEnabled" valuePropName="checked" noStyle>
                  <Switch
                    checkedChildren="GST"
                    unCheckedChildren="GST"
                    aria-label="Enable GST on purchase order"
                  />
                </Form.Item>
              </Tooltip>
            </Space>
            <Form.List
              key={`po-lines-${lineListEpoch}`}
              name="lineItems"
              rules={[
                {
                  validator: async (_, items) => {
                    const filled = (items ?? []).filter(
                      (item) =>
                        item?.description?.trim() &&
                        item.quantity != null &&
                        item.unitPrice != null,
                    );
                    if (filled.length < 1) {
                      return Promise.reject(
                        new Error("Add at least one line item"),
                      );
                    }
                  },
                },
              ]}
            >
              {(fields, { add, remove }, { errors }) => {
                const moveLine = (from, to) => {
                  if (!reorderLineItems(form, from, to)) return;
                  pendingLineItemsRef.current = cloneSnapshot(
                    form.getFieldValue("lineItems") ?? [],
                  );
                  setLineListEpoch((e) => e + 1);
                };
                return (
                <>
                  {fields.map((field, index) => (
                    <div
                      key={`${lineListEpoch}-${field.key}`}
                      style={{
                        marginBottom: 12,
                        padding: 12,
                        border: "1px solid #f0f0f0",
                        borderRadius: 8,
                        background: "#fafafa",
                      }}
                    >
                      <Row gutter={[8, 0]} align="top">
                        <Col xs={24}>
                          <Form.Item name={[field.name, "productId"]} hidden>
                            <Input />
                          </Form.Item>
                          <Form.Item name={[field.name, "productLabel"]} hidden>
                            <Input />
                          </Form.Item>
                          <Form.Item
                            label={index === 0 ? "Product" : undefined}
                            style={{ marginBottom: 8 }}
                          >
                            <ProductLinePicker
                              fieldName={field.name}
                              applyProduct={applyProductToPoLine}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={22}>
                          <Form.Item
                            name={[field.name, "description"]}
                            label={index === 0 ? "Description" : undefined}
                            rules={[
                              { required: true, whitespace: true, message: "Description is required" },
                              {
                                max: PO_LINE_LIMITS.description,
                                message: `Max ${PO_LINE_LIMITS.description.toLocaleString()} characters`,
                              },
                            ]}
                            style={{ marginBottom: 8 }}
                          >
                            <TextArea
                              autoSize={{ minRows: 2, maxRows: 12 }}
                              placeholder="Item / service description"
                              maxLength={PO_LINE_LIMITS.description}
                              showCount
                            />
                          </Form.Item>
                        </Col>
                        <Col
                          xs={24}
                          md={2}
                          style={{
                            textAlign: "right",
                            paddingTop: index === 0 ? 30 : 0,
                          }}
                        >
                          <Space size={0} wrap>
                            <LineReorderButtons
                              canMoveUp={index > 0}
                              canMoveDown={index < fields.length - 1}
                              onMoveUp={() => moveLine(index, index - 1)}
                              onMoveDown={() => moveLine(index, index + 1)}
                            />
                            {fields.length > 1 && (
                              <Button
                                type="text"
                                htmlType="button"
                                danger
                                icon={<DeleteOutlined />}
                                aria-label="Remove line item"
                                onClick={() => remove(field.name)}
                              />
                            )}
                          </Space>
                        </Col>
                      </Row>
                      <Row gutter={[12, 8]} align="top">
                        <Col xs={24} sm={12} md={6}>
                          <Form.Item
                            name={[field.name, "hsnSac"]}
                            label={index === 0 ? "SKU / HSN" : undefined}
                            tooltip={
                              index === 0
                                ? "Used for inventory receive when no product is linked"
                                : undefined
                            }
                            rules={[
                              {
                                required: true,
                                whitespace: true,
                                message: "Enter SKU / HSN",
                              },
                              { max: SKU_HSN_LINE_MAX },
                            ]}
                            style={{ marginBottom: 0 }}
                          >
                            <Input
                              maxLength={SKU_HSN_LINE_MAX}
                              placeholder="SKU / HSN"
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6} md={3}>
                          <Form.Item
                            name={[field.name, "quantity"]}
                            label={index === 0 ? "Qty" : undefined}
                            rules={[{ required: true, message: "Required" }]}
                            style={{ marginBottom: 0 }}
                          >
                            <InputNumber min={0.01} style={{ width: "100%" }} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6} md={3}>
                          <Form.Item
                            name={[field.name, "uom"]}
                            label={index === 0 ? "UOM" : undefined}
                            rules={uomFieldRules({ max: PO_LINE_LIMITS.uom })}
                            style={{ marginBottom: 0 }}
                          >
                            <UomSelect placeholder={DEFAULT_UOM} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={8} md={4}>
                          <Form.Item
                            name={[field.name, "unitPrice"]}
                            label={index === 0 ? "Unit price" : undefined}
                            rules={[{ required: true, message: "Required" }]}
                            style={{ marginBottom: 0 }}
                          >
                            <InputNumber min={0} style={{ width: "100%" }} />
                          </Form.Item>
                        </Col>
                        {showDiscount && (
                          <Col xs={12} sm={8} md={3}>
                            <Form.Item
                              name={[field.name, "discountPercent"]}
                              label={index === 0 ? "Disc %" : undefined}
                              style={{ marginBottom: 0 }}
                            >
                              <InputNumber min={0} max={100} style={{ width: "100%" }} />
                            </Form.Item>
                          </Col>
                        )}
                        {gstEnabled && (
                          <Col xs={12} sm={8} md={3}>
                            <Form.Item
                              name={[field.name, "gstRate"]}
                              label={index === 0 ? "GST %" : undefined}
                              style={{ marginBottom: 0 }}
                            >
                              <InputNumber min={0} max={100} style={{ width: "100%" }} />
                            </Form.Item>
                          </Col>
                        )}
                        <Col xs={24} sm={24} md={2}>
                          <div
                            style={{
                              paddingTop: index === 0 ? 30 : 4,
                              textAlign: "right",
                            }}
                          >
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              Amount
                            </Text>
                            <div>
                              <Text strong>
                                {formatPoCurrency(
                                  computeLineTotal(
                                    lineItems?.[index]?.quantity,
                                    lineItems?.[index]?.unitPrice,
                                    lineItems?.[index]?.discountPercent,
                                    lineItems?.[index]?.gstRate,
                                    gstEnabled,
                                    showDiscount,
                                  ),
                                )}
                              </Text>
                            </div>
                          </div>
                        </Col>
                      </Row>
                    </div>
                  ))}
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => add(createEmptyPoLineItem())}
                    block
                  >
                    Add Line Item
                  </Button>
                  <Form.ErrorList errors={errors} />
                </>
                );
              }}
            </Form.List>

            <Divider />
            <Row justify="end">
              <Col xs={24} md={8}>
                <Space direction="vertical" style={{ width: "100%" }} size={4}>
                  <Row justify="space-between">
                    <Text type="secondary">Subtotal</Text>
                    <Text>{formatPoCurrency(totals.subtotal)}</Text>
                  </Row>
                  {showDiscount && totals.discountTotal > 0 && (
                    <Row justify="space-between">
                      <Text type="secondary">Discount</Text>
                      <Text>- {formatPoCurrency(totals.discountTotal)}</Text>
                    </Row>
                  )}
                  {gstEnabled && (
                    <Row justify="space-between">
                      <Text type="secondary">Taxable amount</Text>
                      <Text>{formatPoCurrency(totals.taxableAmount)}</Text>
                    </Row>
                  )}
                  {gstEnabled && totals.taxTotal > 0 && (
                    <Row justify="space-between">
                      <Text type="secondary">GST</Text>
                      <Text>{formatPoCurrency(totals.taxTotal)}</Text>
                    </Row>
                  )}
                  <Row justify="space-between">
                    <Title level={5} style={{ margin: 0 }}>
                      Grand Total
                    </Title>
                    <Title level={5} style={{ margin: 0, color: BRAND }}>
                      {formatPoCurrency(totals.grandTotal)}
                    </Title>
                  </Row>
                </Space>
              </Col>
            </Row>
          </Card>

          <Card title="Signatory / From Details" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item name="fromName" label="Signatory Name">
                  <Input maxLength={120} placeholder="e.g. Rajesh Kumar" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="fromTitle" label="Designation / Title">
                  <Input maxLength={120} placeholder="e.g. Procurement Manager" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="fromPhone" label="Phone">
                  <Input maxLength={30} placeholder="e.g. +91 98765 43210" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="fromEmail" label="Email">
                  <Input maxLength={120} placeholder="e.g. procurement@company.com" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card title="Terms & Notes" style={{ borderRadius: 12, marginBottom: 16 }}>
            <PurchaseOrderTermsSection form={form} settings={poTermsSettings} />
            <Form.Item name="notes" label="Internal Notes">
              <TextArea rows={2} />
            </Form.Item>
          </Card>

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              loading={creating || updating}
              style={{ background: BRAND, borderColor: BRAND }}
            >
              {isEdit ? "Save Changes" : "Create Purchase Order"}
            </Button>
            <Button onClick={() => navigate(-1)}>Cancel</Button>
          </Space>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
