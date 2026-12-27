import React, { useEffect, useMemo, useRef, useState } from "react";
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
  Select,
  Tag,
  Radio,
  Alert,
} from "antd";
import { PlusOutlined, DeleteOutlined } from "@ant-design/icons";
import LineReorderButtons from "@components/LineReorderButtons";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty, PageError } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import ProductSearchSelect from "@components/ProductSearchSelect";
import UomSelect from "@components/UomSelect";
import {
  useGetCustomerPoDeliveryChallanPrefillQuery,
  useListDcSelectableCustomerPosQuery,
} from "@redux/api/customerPoApi";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
import { useGetQuotationSettingsQuery } from "@redux/api/quotationApi";
import {
  useGetDeliveryChallanByIdQuery,
  useGetNextDeliveryChallanNoQuery,
  useGetDeliveryChallanSettingsQuery,
  useCreateDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
} from "@redux/api/deliveryChallanApi";
import { useLazySearchInventorySerialsQuery } from "@redux/api/inventoryApi";
import {
  applyProductToDcLine,
  patchLineItem,
} from "@views/SuperAdmin/Inventory/productUtils";
import {
  DC_REMARK_OPTIONS,
  EMPTY_DC_LINE,
  formatDcDisplay,
  getAvailablePoPrefillLines,
  mapDcLineItemsPayload,
  mapPoPrefillLineToDcLine,
  parseSerialLines,
  toDcDatePayload,
} from "../deliveryChallanUtils";
import {
  buildDerivedShippingFromCustomer,
  computeRefreshedShippingFields,
  CUSTOMER_DERIVED_SHIPPING_FIELDS,
} from "./shippingUtils";
import { deliveryChallanBasePath } from "../deliveryChallanPaths";

const { TextArea } = Input;
const { Text, Title } = Typography;
const BRAND = "#701a40";

function applyCustomerToForm(form, customer, lastDerivedShippingRef) {
  if (!customer) return;
  const currentValues = form.getFieldsValue(CUSTOMER_DERIVED_SHIPPING_FIELDS);
  const { updates, nextDerived } = computeRefreshedShippingFields(
    currentValues,
    customer,
    lastDerivedShippingRef?.current ?? null,
  );
  if (lastDerivedShippingRef) {
    lastDerivedShippingRef.current = nextDerived;
  }
  form.setFieldsValue({
    customerId: customer.id,
    ...updates,
  });
}

function LineProductField({ fieldName, disabled }) {
  const form = Form.useFormInstance();
  const productId = Form.useWatch(["lineItems", fieldName, "productId"]);
  const line = Form.useWatch(["lineItems", fieldName]) || {};
  const displayLabel =
    line.productName || line.description || line.sku || null;
  const initialProduct = productId
    ? {
        id: productId,
        name: line.productName || line.description || "",
        sku: line.sku || undefined,
      }
    : null;
  return (
    <Form.Item label="Product">
      <ProductSearchSelect
        disabled={disabled}
        value={productId || undefined}
        displayLabel={displayLabel}
        initialProduct={initialProduct}
        onSelect={(_pid, product) => {
          if (!product) {
            patchLineItem(form, fieldName, {
              productId: null,
            });
            return;
          }
          patchLineItem(form, fieldName, {
            ...applyProductToDcLine(product),
            // Linked serials are valid only for the product they were selected from.
            ...(product.id !== productId ? { inventorySerials: [] } : {}),
          });
        }}
      />
    </Form.Item>
  );
}

function LineSerialFields({ fieldName, disabled, canUseInventorySerials }) {
  const form = Form.useFormInstance();
  const [searchSerials, { isFetching }] = useLazySearchInventorySerialsQuery();
  const [serialOptions, setSerialOptions] = useState([]);
  const branchId = Form.useWatch("branchId", form);
  const line = Form.useWatch(["lineItems", fieldName], form) || {};
  const serialMode = line.serialMode || "manual";
  const productId = line.productId;

  const handleInventorySearch = async (search = "") => {
    if (!productId || !branchId) return [];
    const res = await searchSerials({
      search,
      productId,
      branchId,
      status: "IN_STOCK",
      limit: 50,
    }).unwrap();
    const list = Array.isArray(res?.data) ? res.data : [];
    const options = list.map((serial) => ({
      value: serial.id,
      label: serial.serialNumber,
    }));
    setSerialOptions(options);
    return options;
  };

  return (
    <>
      <Form.Item
        name={[fieldName, "serialMode"]}
        label="Serial number source"
        extra={
          canUseInventorySerials
            ? "Use inventory serials when stock should reduce on dispatch. Use without inventory for display-only challan serials."
            : "Inventory serials require Inventory Create permission. Without inventory serials are display-only."
        }
      >
        <Radio.Group
          disabled={disabled}
          optionType="button"
          buttonStyle="solid"
          onChange={() => {
            patchLineItem(form, fieldName, {
              inventorySerials: [],
              manualSerialText: "",
            });
          }}
          options={[
            {
              value: "inventory",
              label: "From inventory",
              disabled: !canUseInventorySerials,
            },
            { value: "manual", label: "Without inventory" },
          ]}
        />
      </Form.Item>
      {serialMode === "inventory" ? (
        <Form.Item
          name={[fieldName, "inventorySerials"]}
          label="Inventory serial numbers"
          extra={
            productId
              ? "Selected serials are linked to this DC and removed from inventory when the DC is dispatched."
              : "Select a product first to choose inventory serial numbers."
          }
          rules={[
            {
              validator: async (_, value = []) => {
                const lower = value
                  .map((s) => (s?.label || s?.serialNumber || "").trim().toLowerCase())
                  .filter(Boolean);
                if (new Set(lower).size !== lower.length) {
                  throw new Error("Duplicate serial numbers are not allowed");
                }
                const allLines = form.getFieldValue("lineItems") || [];
                const otherSerials = new Set();
                allLines.forEach((otherLine, idx) => {
                  if (idx === fieldName || !otherLine) return;
                  if ((otherLine.serialMode || "manual") === "inventory") {
                    for (const s of otherLine.inventorySerials || []) {
                      const label = (s?.label || s?.serialNumber || "").trim().toLowerCase();
                      if (label) otherSerials.add(label);
                    }
                  } else {
                    for (const s of parseSerialLines(otherLine.manualSerialText)) {
                      otherSerials.add(s.toLowerCase());
                    }
                  }
                });
                if (lower.some((n) => otherSerials.has(n))) {
                  throw new Error(
                    "Duplicate serial numbers across lines are not allowed",
                  );
                }
                const qty = Number(
                  form.getFieldValue(["lineItems", fieldName, "quantity"]),
                );
                if (value.length > 0 && Number.isFinite(qty) && value.length !== qty) {
                  throw new Error(
                    `Serial count (${value.length}) must match quantity (${qty})`,
                  );
                }
              },
            },
          ]}
        >
          <Select
            mode="multiple"
            labelInValue
            showSearch
            disabled={
              disabled || !canUseInventorySerials || !productId || !branchId
            }
            loading={isFetching}
            placeholder="Search and select in-stock serial numbers"
            filterOption={false}
            options={serialOptions}
            onSearch={handleInventorySearch}
            onFocus={() => handleInventorySearch("")}
            notFoundContent={
              productId && branchId
                ? "No in-stock serials found"
                : "Select branch and product first"
            }
            style={{ width: "100%" }}
          />
        </Form.Item>
      ) : (
        <Form.Item
          name={[fieldName, "manualSerialText"]}
          label="Serial numbers"
          extra="Without inventory. One per line or comma-separated; shown on this challan only."
          rules={[
            {
              validator: async (_, value) => {
                const nums = parseSerialLines(value);
                const lower = nums.map((n) => n.toLowerCase());
                if (new Set(lower).size !== lower.length) {
                  throw new Error("Duplicate serial numbers are not allowed");
                }
                const allLines = form.getFieldValue("lineItems") || [];
                const otherSerials = new Set();
                allLines.forEach((otherLine, idx) => {
                  if (idx === fieldName || !otherLine) return;
                  if ((otherLine.serialMode || "manual") === "inventory") {
                    for (const s of otherLine.inventorySerials || []) {
                      const label = (s?.label || s?.serialNumber || "").trim().toLowerCase();
                      if (label) otherSerials.add(label);
                    }
                  } else {
                    for (const s of parseSerialLines(otherLine.manualSerialText)) {
                      otherSerials.add(s.toLowerCase());
                    }
                  }
                });
                if (lower.some((n) => otherSerials.has(n))) {
                  throw new Error(
                    "Duplicate serial numbers across lines are not allowed",
                  );
                }
              },
            },
          ]}
        >
          <TextArea
            rows={5}
            disabled={disabled}
            placeholder="Paste or type serial numbers…"
            style={{ fontSize: 15, minHeight: 110 }}
          />
        </Form.Item>
      )}
    </>
  );
}

export default function DeliveryChallanCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = deliveryChallanBasePath(pathname);
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canUseInventorySerials = can(MODULE.INVENTORY, "create");
  const canViewCustomerPos = can(MODULE.CUSTOMER_POS, "view");
  const [form] = Form.useForm();
  const {
    branches,
    createBranchId,
    membershipError,
  } = useBranch();
  const [customerSeed, setCustomerSeed] = useState(null);
  const lastDerivedShippingRef = useRef(null);
  const formBranchId = Form.useWatch("branchId", form);
  const prevFormBranchRef = useRef(null);

  const { data: settingsRes } = useGetQuotationSettingsQuery();
  const settings = settingsRes?.data;
  const {
    data: dcSettingsRes,
    isFetching: dcSettingsFetching,
  } = useGetDeliveryChallanSettingsQuery();
  const dcSettings = dcSettingsRes?.data;
  const appliedDcDefaults = useRef(false);
  const appliedPoPrefillRef = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const poId = !isEdit ? searchParams.get("poId") : null;
  const {
    data: existingRes,
    isLoading,
    error: loadError,
  } = useGetDeliveryChallanByIdQuery(id, {
    skip: !isEdit,
  });
  const [createDc, { isLoading: creating }] = useCreateDeliveryChallanMutation();
  const [updateDc, { isLoading: updating }] = useUpdateDeliveryChallanMutation();

  const existing = existingRes?.data;
  const effectivePoId = poId || existing?.customerPoId || null;
  const excludeDcId =
    isEdit && existing?.status === "DRAFT" ? id : undefined;
  const [poSearch, setPoSearch] = useState("");
  const [debouncedPoSearch, setDebouncedPoSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPoSearch(poSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [poSearch]);

  const {
    currentData: selectablePosRes,
    isFetching: selectablePosFetching,
  } = useListDcSelectableCustomerPosQuery(
    {
      ...(effectivePoId ? { includePoId: effectivePoId } : {}),
      ...(excludeDcId ? { excludeDcId } : {}),
      ...(debouncedPoSearch ? { search: debouncedPoSearch } : {}),
    },
    { skip: !canViewCustomerPos || (isEdit && !existing) },
  );
  const selectablePos = selectablePosRes?.data || [];
  const {
    currentData: poPrefillRes,
    isFetching: poPrefillFetching,
    error: poPrefillError,
  } = useGetCustomerPoDeliveryChallanPrefillQuery(
    effectivePoId ? { id: effectivePoId, excludeDcId } : undefined,
    {
      skip: !canViewCustomerPos || !effectivePoId,
    },
  );
  const watchedLineItems = Form.useWatch("lineItems", form);

  useEffect(() => {
    if (!poId) {
      appliedPoPrefillRef.current = null;
      return;
    }
    if (
      isEdit ||
      dcSettingsFetching ||
      !poPrefillRes?.data ||
      poPrefillRes.data.poId !== poId ||
      appliedPoPrefillRef.current === poId
    ) {
      return;
    }
    appliedPoPrefillRef.current = poId;
    const prefill = poPrefillRes.data;
    setCustomerSeed({ id: prefill.customerId, companyName: prefill.companyName });

    const deliverableLines = (prefill.lines || []).filter(
      (line) => Number(line.remainingQty ?? 0) > 0,
    );
    const mappedLines = deliverableLines.map((line) =>
      mapPoPrefillLineToDcLine(line, dcSettings),
    );

    applyCustomerToForm(
      form,
      {
        id: prefill.customerId,
        companyName: prefill.companyName,
        pocName: prefill.pocName,
        pocPhone: prefill.pocPhone,
        address: prefill.address,
        city: prefill.city,
        state: prefill.state,
        pincode: prefill.pincode,
        gstNumber: prefill.gstNumber,
      },
      lastDerivedShippingRef,
    );

    form.setFieldsValue({
      branchId: prefill.branchId || form.getFieldValue("branchId"),
      customerId: prefill.customerId,
      customerPoNumber: prefill.poNumber,
      customerPoDate: prefill.receivedDate ? dayjs(prefill.receivedDate) : null,
      transportMode:
        form.getFieldValue("transportMode") || dcSettings?.defaultTransportMode,
      addWarranty: false,
      lineItems: mappedLines,
    });
  }, [isEdit, poId, poPrefillRes, dcSettings, dcSettingsFetching, form]);
  const { data: nextNoRes } = useGetNextDeliveryChallanNoQuery(
    { branchId: formBranchId },
    { skip: isEdit || !formBranchId || membershipError },
  );
  const isDraftEdit = isEdit && existing?.status === "DRAFT";
  const isDispatchedDcNoEdit = isEdit && existing?.status === "DISPATCHED";
  const formLocked = isEdit && existing && !isDraftEdit;
  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: b.code ? `${b.name} (${b.code})` : b.name,
      })),
    [branches],
  );

  useEffect(() => {
    if (isEdit || !createBranchId) return;
    if (!form.getFieldValue("branchId")) {
      form.setFieldsValue({ branchId: createBranchId });
    }
  }, [isEdit, createBranchId, form]);

  useEffect(() => {
    if (isEdit || !dcSettings || appliedDcDefaults.current || appliedPoPrefillRef.current) return;
    appliedDcDefaults.current = true;
    const line = form.getFieldValue("lineItems")?.[0] ?? {};
    form.setFieldsValue({
      branchId: form.getFieldValue("branchId") || createBranchId || undefined,
      transportMode:
        form.getFieldValue("transportMode") || dcSettings.defaultTransportMode,
      addWarranty: false,
      lineItems: [
        {
          ...EMPTY_DC_LINE,
          ...line,
          remark: dcSettings.defaultRemark || line.remark || "REGULAR_SALES",
          uom: dcSettings.defaultUom || line.uom || "No.",
        },
      ],
    });
  }, [isEdit, dcSettings, form, createBranchId]);

  const isPoLinked = Boolean(poId || existing?.customerPoId);
  const missingPoViewForLinkedDc = !canViewCustomerPos && isPoLinked;
  const poPrefillLines = useMemo(
    () =>
      effectivePoId && poPrefillRes?.data?.poId === effectivePoId
        ? poPrefillRes.data.lines || []
        : [],
    [effectivePoId, poPrefillRes],
  );
  const poLineById = useMemo(
    () =>
      new Map(
        poPrefillLines
          .filter((l) => l?.customerPoLineId)
          .map((l) => [l.customerPoLineId, l]),
      ),
    [poPrefillLines],
  );
  const availablePoLines = useMemo(
    () => getAvailablePoPrefillLines(poPrefillLines, watchedLineItems),
    [poPrefillLines, watchedLineItems],
  );
  const poHasNoProducts = Boolean(
    poId && poPrefillRes?.data?.poId === poId && poPrefillLines.length === 0,
  );
  const poAllLinesFulfilled = Boolean(
    poId &&
      poPrefillRes?.data?.poId === poId &&
      poPrefillLines.length > 0 &&
      poPrefillLines.every((l) => Number(l.remainingQty ?? 0) <= 0),
  );
  const poNoDeliverableLines = poHasNoProducts || poAllLinesFulfilled;
  const poPrefillErrorForLinkedDc = Boolean(
    effectivePoId && canViewCustomerPos && poPrefillError,
  );
  const poPrefillReady = Boolean(
    poPrefillError ||
      (poPrefillRes?.data?.poId === poId && appliedPoPrefillRef.current === poId),
  );
  const waitingForPoPrefill = Boolean(
    poId && (poPrefillFetching || dcSettingsFetching || !poPrefillReady),
  );

  useEffect(() => {
    if (isEdit || !formBranchId) return;
    if (prevFormBranchRef.current === formBranchId) return;
    const isFirst = prevFormBranchRef.current == null;
    prevFormBranchRef.current = formBranchId;
    if (isFirst) return;
  }, [isEdit, formBranchId, form]);

  useEffect(() => {
    if (isEdit || !nextNoRes?.data?.dcNo || !formBranchId) return;
    form.setFieldsValue({ dcNo: nextNoRes.data.dcNo });
  }, [isEdit, formBranchId, nextNoRes, form]);

  useEffect(() => {
    if (!existing) return;
    setCustomerSeed(existing.customer ?? null);
    lastDerivedShippingRef.current = existing.customer
      ? buildDerivedShippingFromCustomer(existing.customer)
      : null;
    form.setFieldsValue({
      branchId: existing.branchId,
      dcNo: existing.dcNo,
      customerId: existing.customerId,
      challanDate: existing.challanDate ? dayjs(existing.challanDate) : null,
      customerPoNumber: existing.customerPoNumber,
      customerPoDate: existing.customerPoDate
        ? dayjs(existing.customerPoDate)
        : null,
      transportMode: existing.transportMode,
      addWarranty: false,
      totalAmount: existing.totalAmount,
      notes: existing.notes,
      shippingCompanyName: existing.shippingCompanyName,
      shippingContactName: existing.shippingContactName,
      shippingPhone: existing.shippingPhone,
      shippingAddress: existing.shippingAddress,
      shippingCity: existing.shippingCity,
      shippingState: existing.shippingState,
      shippingPincode: existing.shippingPincode,
      shippingGstNumber: existing.shippingGstNumber,
      lineItems: (existing.lineItems ?? []).map((line) => {
        return {
          ...EMPTY_DC_LINE,
          customerPoLineId: line.customerPoLineId ?? undefined,
          productId: line.productId,
          description: line.description,
          sku: line.sku,
          hsnSac: line.hsnSac,
          uom: line.uom,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          remark: line.remark,
          remarkOther: line.remarkOther,
          manualSerialText: (line.serials ?? [])
            .filter((s) => !s.inventorySerialId)
            .map((s) => s.serialNumber)
            .join("\n"),
          inventorySerials: (line.serials ?? [])
            .filter((s) => s.inventorySerialId)
            .map((s) => ({
              value: s.inventorySerialId,
              label: s.serialNumber,
            })),
          serialMode: (line.serials ?? []).some((s) => s.inventorySerialId)
            ? "inventory"
            : "manual",
        };
      }),
    });
  }, [existing, form]);

  const initialValues = useMemo(
    () => ({
      branchId: createBranchId || undefined,
      dcNo: "",
      challanDate: dayjs(),
      addWarranty: false,
      lineItems: [{ ...EMPTY_DC_LINE }],
    }),
    [createBranchId],
  );

  const save = async (values) => {
    if (isDispatchedDcNoEdit) {
      try {
        const saved = await updateDc({
          id,
          dcNo: values.dcNo.trim(),
        }).unwrap();
        notify("success", { message: "DC number updated" });
        navigate(`${base}/${saved?.data?.id || id}`);
      } catch (err) {
        notify("error", {
          message: "Save failed",
          description: Helpers.errorHandler(err),
        });
      }
      return;
    }

    if (!values.branchId) {
      notify("error", {
        message: "Select a branch",
        description: "Branch is required for the challan number and access.",
      });
      return;
    }

    const nonZeroLineItems = (values.lineItems || []).filter(
      (item) => Number(item?.quantity) > 0,
    );

    if (isPoLinked && nonZeroLineItems.length === 0) {
      notify("error", {
        message: "No deliverable PO lines",
        description:
          "All lines on this Customer PO are already fulfilled.",
      });
      return;
    }

    const payload = {
      ...(isEdit ||
      (values.dcNo?.trim() && values.dcNo.trim() !== nextNoRes?.data?.dcNo)
        ? { dcNo: values.dcNo.trim() }
        : {}),
      customerId: values.customerId,
      branchId: values.branchId,
      challanDate: toDcDatePayload(values.challanDate),
      customerPoId: poId || existing?.customerPoId || null,
      customerPoNumber: values.customerPoNumber || null,
      customerPoDate: values.customerPoDate
        ? toDcDatePayload(values.customerPoDate)
        : null,
      transportMode: values.transportMode || null,
      addWarranty: false,
      totalAmount:
        values.totalAmount === undefined || values.totalAmount === null
          ? null
          : Number(values.totalAmount),
      notes: values.notes || null,
      shippingCompanyName: values.shippingCompanyName || null,
      shippingContactName: values.shippingContactName || null,
      shippingPhone: values.shippingPhone || null,
      shippingAddress: values.shippingAddress || null,
      shippingCity: values.shippingCity || null,
      shippingState: values.shippingState || null,
      shippingPincode: values.shippingPincode || null,
      shippingGstNumber: values.shippingGstNumber || null,
      lineItems: mapDcLineItemsPayload(nonZeroLineItems),
    };

    try {
      let saved;
      if (isEdit) {
        saved = await updateDc({ id, ...payload }).unwrap();
      } else {
        saved = await createDc(payload).unwrap();
      }
      const savedId = saved?.data?.id || id;
      notify("success", {
        message: isEdit ? "Delivery challan updated" : "Delivery challan created",
      });
      navigate(`${base}/${savedId}`);
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isEdit && isLoading) {
    return (
      <AppLayout>
        <PageLoading />
      </AppLayout>
    );
  }
  if (isEdit && !existing) {
    const message = Helpers.errorHandler(loadError);
    if (loadError?.status === 403) {
      return (
        <AppLayout>
          <PageError
            status="403"
            title="Access denied"
            subTitle={message}
            homePath={base}
            actionLabel="Back to delivery challans"
          />
        </AppLayout>
      );
    }

    return (
      <AppLayout>
        <PageEmpty
          title="Delivery challan not found"
          description={
            loadError?.status === 404
              ? "This delivery challan was deleted or does not exist."
              : message
          }
          actionLabel="Back to delivery challans"
          onAction={() => navigate(base)}
        />
      </AppLayout>
    );
  }

  if (waitingForPoPrefill) {
    return (
      <AppLayout>
        <PageLoading tip="Loading Customer PO details…" />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={
          isEdit
            ? formatDcDisplay(existing?.branch, existing?.dcNo || "challan")
            : "New Delivery Challan"
        }
        subtitle={
          isDispatchedDcNoEdit
            ? "Update the DC number for this dispatched challan"
            : "Header, DC number, products, and serials"
        }
        roleTag="Sales"
        backPath={base}
      >
        {membershipError ? (
          <PageEmpty title="No branch assigned" />
        ) : (
          <>
          {missingPoViewForLinkedDc && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 16 }}
              message="Customer PO permission required"
              description="This Delivery Challan is linked to a Customer PO, which requires Customer POs (view) permission to edit."
            />
          )}
          {effectivePoId && canViewCustomerPos && poPrefillError && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="Customer PO could not be loaded"
              description={
                Helpers.errorHandler(poPrefillError) ||
                "The linked Customer PO could not be loaded due to permission or availability."
              }
            />
          )}
          <Form
            form={form}
            layout="vertical"
            initialValues={initialValues}
            onFinish={save}
            disabled={formLocked && !isDispatchedDcNoEdit}
            scrollToFirstError={{ behavior: "smooth", block: "center" }}
            validateTrigger={["onChange", "onBlur"]}
          >
            <Space direction="vertical" size="middle" style={{ width: "100%" }}>
              <Card title="Header">
                <Title level={5} style={{ marginTop: 0 }}>
                  {settings?.companyName || "Company letterhead"}
                </Title>
                <Text type="secondary">
                  {[settings?.companyAddress, settings?.companyCity]
                    .filter(Boolean)
                    .join(", ") || "Letterhead from Quotes settings is used on the PDF."}
                </Text>
                {settings?.companyGstin ? (
                  <div>
                    <Text type="secondary">GSTIN: {settings.companyGstin}</Text>
                  </div>
                ) : null}
              </Card>

              <Card title="Challan details">
                <Row gutter={16}>
                  <Col xs={24} md={8}>
                    <Form.Item
                      name="branchId"
                      label="Branch"
                      rules={[{ required: true, message: "Select a branch" }]}
                      extra={
                        formLocked
                          ? "Branch is fixed after dispatch"
                          : "DC number uses this branch"
                      }
                    >
                      <Select
                        size="large"
                        showSearch
                        optionFilterProp="label"
                        placeholder="Select branch"
                        options={branchOptions}
                        disabled={formLocked}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item
                      name="dcNo"
                      label="DC No"
                      rules={isEdit ? [{ required: true, message: "Enter DC number" }] : []}
                      extra={
                        isEdit
                          ? undefined
                          : "Suggested next number. You can edit it; if unchanged, the server assigns the current next number when saved."
                      }
                    >
                      <Input
                        size="large"
                        placeholder="DC-0001"
                        disabled={
                    (formLocked && !isDispatchedDcNoEdit) ||
                    (missingPoViewForLinkedDc && !isDispatchedDcNoEdit) ||
                    (poPrefillErrorForLinkedDc && !isDispatchedDcNoEdit) ||
                    (Boolean(poId) && poNoDeliverableLines)
                  }
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item
                      name="challanDate"
                      label="Date"
                      rules={[{ required: true, message: "Select date" }]}
                    >
                      <DatePicker size="large" style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item name="transportMode" label="Courier / transport">
                      <Input size="large" placeholder="e.g. Bluedart" />
                    </Form.Item>
                  </Col>
                  {canViewCustomerPos && (
                  <Col xs={24} md={8}>
                    <Form.Item label="Customer PO">
                      <Select
                        size="large"
                        showSearch
                        filterOption={false}
                        allowClear={!isEdit}
                        disabled={isEdit}
                        loading={selectablePosFetching}
                        placeholder="Select Customer PO (optional)"
                        value={effectivePoId || undefined}
                        optionFilterProp="label"
                        onSearch={(val) => setPoSearch(val)}
                        onChange={(val) => {
                          if (isEdit) return;
                          if (!val) setPoSearch("");
                          setSearchParams(
                            (prev) => {
                              const next = new URLSearchParams(prev);
                              if (val) next.set("poId", val);
                              else next.delete("poId");
                              return next;
                            },
                            { replace: true },
                          );
                        }}
                        options={selectablePos.map((po) => {
                          const dateStr = po.receivedDate
                            ? dayjs(po.receivedDate).format("DD MMM YYYY")
                            : "";
                          return {
                            value: po.id,
                            label: `${po.poNumber} - ${po.customerName} (${po.fulfillmentStatus}, Rem: ${po.remainingQty}/${po.orderedQty})${dateStr ? ` - ${dateStr}` : ""}`,
                            po,
                          };
                        })}
                        optionRender={(option) => {
                          const po = option.data?.po;
                          if (!po) return option.label;
                          const statusColor =
                            po.fulfillmentStatus === "Fully dispatched"
                              ? "green"
                              : po.fulfillmentStatus === "Partial"
                                ? "orange"
                                : "blue";
                          return (
                            <Space direction="vertical" size={0} style={{ width: "100%" }}>
                              <Space style={{ width: "100%", justifyContent: "space-between" }}>
                                <Text strong>{po.poNumber}</Text>
                                <Tag color={statusColor} style={{ marginInlineEnd: 0 }}>
                                  {po.fulfillmentStatus}
                                </Tag>
                              </Space>
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                {po.customerName} • Rem: {po.remainingQty} / {po.orderedQty}
                                {po.draftReservedQty > 0 ? ` (Draft: ${po.draftReservedQty})` : ""}
                                {po.receivedDate
                                  ? ` • ${dayjs(po.receivedDate).format("DD MMM YYYY")}`
                                  : ""}
                              </Text>
                            </Space>
                          );
                        }}
                      />
                    </Form.Item>
                  </Col>
                  )}
                  <Col xs={24} md={8}>
                    <Form.Item name="customerPoNumber" label="PO No">
                      <Input size="large" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item name="customerPoDate" label="PO Date">
                      <DatePicker size="large" style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item name="totalAmount" label="Total amount (optional)">
                      <InputNumber
                        size="large"
                        style={{ width: "100%" }}
                        min={0}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>

              <Card title="Customer">
                <Form.Item
                  name="customerId"
                  label="Customer"
                  rules={[{ required: true, message: "Select a customer" }]}
                >
                  <CustomerSearchSelect
                    size="large"
                    initialCustomer={customerSeed}
                    onSelect={(_id, customer) =>
                      applyCustomerToForm(form, customer, lastDerivedShippingRef)
                    }
                  />
                </Form.Item>
                <Row gutter={16}>
                  <Col xs={24} md={12}>
                    <Form.Item name="shippingCompanyName" label="Company / ship-to">
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item name="shippingContactName" label="Contact">
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item name="shippingPhone" label="Phone">
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item name="shippingCity" label="City">
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item name="shippingAddress" label="Address">
                      <TextArea rows={2} />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>

              <Card title="Line items">
                {poId && poNoDeliverableLines ? (
                  <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message={
                      poHasNoProducts
                        ? "This Customer PO has no product lines"
                        : "All lines on this Customer PO are already fulfilled"
                    }
                    description={
                      poHasNoProducts
                        ? "Add products to the Customer PO first before creating a Delivery Challan."
                        : "There are no remaining quantities left to dispatch for this PO."
                    }
                  />
                ) : null}
                <Form.List name="lineItems">
                  {(fields, { add, remove, move }) => (
                    <Space direction="vertical" style={{ width: "100%" }} size="middle">
                      {fields.map((field, index) => {
                        const customerPoLineId = form.getFieldValue([
                          "lineItems",
                          field.name,
                          "customerPoLineId",
                        ]);
                        const remainingQty =
                          form.getFieldValue([
                            "lineItems",
                            field.name,
                            "remainingQty",
                          ]) ?? poLineById.get(customerPoLineId)?.remainingQty;
                        const maxQty =
                          typeof remainingQty === "number"
                            ? remainingQty
                            : undefined;
                        return (
                        <Card
                          key={field.key}
                          size="small"
                          extra={
                            !formLocked ? (
                              <Space size={0}>
                                <LineReorderButtons
                                  canMoveUp={index > 0}
                                  canMoveDown={index < fields.length - 1}
                                  onMoveUp={() => move(index, index - 1)}
                                  onMoveDown={() => move(index, index + 1)}
                                />
                                {isPoLinked || fields.length > 1 ? (
                                  <Button
                                    type="text"
                                    htmlType="button"
                                    danger
                                    icon={<DeleteOutlined />}
                                    onClick={() => remove(field.name)}
                                  />
                                ) : null}
                              </Space>
                            ) : null
                          }
                        >
                          <Form.Item name={[field.name, "productId"]} hidden>
                            <Input />
                          </Form.Item>
                          <Form.Item name={[field.name, "customerPoLineId"]} hidden>
                            <Input />
                          </Form.Item>
                          <LineProductField
                            fieldName={field.name}
                            disabled={formLocked || isPoLinked}
                          />
                          <Form.Item
                            name={[field.name, "description"]}
                            label="Item name"
                            rules={[{ required: true, message: "Enter item name" }]}
                          >
                            <TextArea rows={2} disabled={formLocked} />
                          </Form.Item>
                          <Row gutter={12}>
                            <Col xs={12} md={6}>
                              <Form.Item
                                name={[field.name, "quantity"]}
                                label="Qty"
                                extra={
                                  typeof maxQty === "number"
                                    ? `Remaining: ${maxQty}`
                                    : undefined
                                }
                                rules={[
                                  { required: true, message: "Enter quantity" },
                                  {
                                    type: "number",
                                    min: 0.01,
                                    message: "Quantity must be greater than 0",
                                  },
                                  ...(typeof maxQty === "number"
                                    ? [
                                        {
                                          type: "number",
                                          max: maxQty,
                                          message: `Cannot exceed remaining qty (${maxQty})`,
                                        },
                                      ]
                                    : []),
                                ]}
                              >
                                <InputNumber
                                  size="large"
                                  min={0.01}
                                  max={maxQty}
                                  style={{ width: "100%" }}
                                />
                              </Form.Item>
                            </Col>
                            <Col xs={12} md={6}>
                              <Form.Item
                                name={[field.name, "uom"]}
                                label="UOM"
                                rules={[
                                  { required: true, message: "Select UOM" },
                                ]}
                              >
                                <UomSelect disabled={formLocked} />
                              </Form.Item>
                            </Col>
                            <Col xs={12} md={6}>
                              <Form.Item name={[field.name, "sku"]} label="SKU / HSN">
                                <Input size="large" disabled={formLocked} />
                              </Form.Item>
                            </Col>
                            <Col xs={12} md={6}>
                              <Form.Item
                                name={[field.name, "remark"]}
                                label="Remark"
                                rules={[
                                  {
                                    required: true,
                                    message: "Select a remark",
                                  },
                                ]}
                              >
                                <Select size="large" options={DC_REMARK_OPTIONS} />
                              </Form.Item>
                            </Col>
                          </Row>
                          <Form.Item
                            noStyle
                            shouldUpdate={(prev, next) =>
                              prev.lineItems?.[field.name]?.remark !==
                              next.lineItems?.[field.name]?.remark
                            }
                          >
                            {() =>
                              form.getFieldValue([
                                "lineItems",
                                field.name,
                                "remark",
                              ]) === "OTHERS" ? (
                                <Form.Item
                                  name={[field.name, "remarkOther"]}
                                  label="Other remark"
                                  rules={[
                                    {
                                      required: true,
                                      message: "Enter a remark",
                                    },
                                  ]}
                                >
                                  <Input />
                                </Form.Item>
                              ) : null
                            }
                          </Form.Item>
                          <LineSerialFields
                            fieldName={field.name}
                            disabled={formLocked}
                            canUseInventorySerials={canUseInventorySerials}
                          />
                        </Card>
                        );
                      })}
                      {!formLocked && !isPoLinked ? (
                        <Button
                          icon={<PlusOutlined />}
                          onClick={() =>
                            add({
                              ...EMPTY_DC_LINE,
                              remark:
                                dcSettings?.defaultRemark || "REGULAR_SALES",
                              uom: dcSettings?.defaultUom || "No.",
                            })
                          }
                        >
                          Add line
                        </Button>
                      ) : null}
                      {!formLocked && isPoLinked && poPrefillLines.length > 0 ? (
                        <Select
                          value={null}
                          disabled={availablePoLines.length === 0}
                          placeholder={
                            availablePoLines.length === 0
                              ? "All deliverable PO lines added"
                              : "Add PO line..."
                          }
                          options={availablePoLines.map((line) => ({
                            value: line.customerPoLineId,
                            label: `${line.productName || line.description} (Remaining: ${line.remainingQty}, Dispatched: ${line.dispatchedQty ?? 0}, Draft: ${line.draftReservedQty ?? 0}${line.uom ? ` ${line.uom}` : ""})`,
                          }))}
                          onSelect={(selectedId) => {
                            const selectedLine = poLineById.get(selectedId);
                            if (selectedLine) {
                              add(mapPoPrefillLineToDcLine(selectedLine, dcSettings));
                            }
                          }}
                          style={{ width: "100%", maxWidth: 480 }}
                        />
                      ) : null}
                    </Space>
                  )}
                </Form.List>
              </Card>

              <Space>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={creating || updating}
                  style={{ background: BRAND }}
                  disabled={
                    (formLocked && !isDispatchedDcNoEdit) ||
                    (missingPoViewForLinkedDc && !isDispatchedDcNoEdit) ||
                    (poPrefillErrorForLinkedDc && !isDispatchedDcNoEdit) ||
                    (Boolean(poId) && poNoDeliverableLines)
                  }
                >
                  {isDispatchedDcNoEdit
                    ? "Save DC number"
                    : isEdit
                      ? "Save"
                      : "Create draft"}
                </Button>
                <Button onClick={() => navigate(base)}>
                  Back
                </Button>
              </Space>
            </Space>
          </Form>
          </>
        )}
      </PageShell>
    </AppLayout>
  );
}
