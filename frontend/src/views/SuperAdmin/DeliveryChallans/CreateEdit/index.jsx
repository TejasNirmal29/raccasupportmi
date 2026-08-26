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
  Radio,
  Switch,
  Modal,
} from "antd";
import { PlusOutlined, DeleteOutlined } from "@ant-design/icons";
import LineReorderButtons from "@components/LineReorderButtons";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import ProductSearchSelect from "@components/ProductSearchSelect";
import UomSelect from "@components/UomSelect";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
import { useGetQuotationSettingsQuery } from "@redux/api/quotationApi";
import {
  useSearchInventorySerialsQuery,
} from "@redux/api/inventoryApi";
import {
  useGetDeliveryChallanByIdQuery,
  useGetNextDeliveryChallanNoQuery,
  useGetDeliveryChallanSettingsQuery,
  useCreateDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
  useAddDeliveryChallanInventorySerialsMutation,
} from "@redux/api/deliveryChallanApi";
import {
  applyProductToDcLine,
  patchLineItem,
} from "@views/SuperAdmin/Inventory/productUtils";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  DC_REMARK_OPTIONS,
  EMPTY_DC_LINE,
  formatDcDisplay,
  mapDcLineItemsPayload,
  parseSerialLines,
  toDcDatePayload,
} from "../deliveryChallanUtils";
import { deliveryChallanBasePath } from "../deliveryChallanPaths";

const { TextArea } = Input;
const { Text, Title } = Typography;
const BRAND = "#701a40";

function applyCustomerToForm(form, customer) {
  if (!customer) return;
  form.setFieldsValue({
    customerId: customer.id,
    shippingCompanyName: customer.companyName || "",
    shippingContactName: customer.pocName || "",
    shippingPhone: customerContactPhone(customer),
    shippingAddress: customer.address || "",
    shippingCity: customer.city || "",
    shippingGstNumber: customer.gstNumber || "",
  });
}

function LineProductField({ fieldName, disabled }) {
  const form = Form.useFormInstance();
  const productId = Form.useWatch(["lineItems", fieldName, "productId"]);
  return (
    <Form.Item label="Product">
      <ProductSearchSelect
        disabled={disabled}
        value={productId || undefined}
        onSelect={(_pid, product) => {
          if (!product) {
            patchLineItem(form, fieldName, {
              productId: null,
              inventorySerialIds: [],
              inventorySerialOptions: [],
            });
            return;
          }
          patchLineItem(form, fieldName, applyProductToDcLine(product));
        }}
      />
    </Form.Item>
  );
}

function LineSerialFields({ fieldName, disabled }) {
  const form = Form.useFormInstance();
  const { can } = useModulePermission();
  const canAddInventorySerials = can(MODULE.INVENTORY, "create");
  const branchId = Form.useWatch("branchId");
  const productId = Form.useWatch(["lineItems", fieldName, "productId"]);
  const serialMode = Form.useWatch(["lineItems", fieldName, "serialMode"]);
  const [search, setSearch] = useState("");
  const [debounced] = useDebounce(search, 300);
  const [addOpen, setAddOpen] = useState(false);
  const [serialText, setSerialText] = useState("");
  const notify = useNotifier();
  const [addSerials, { isLoading: adding }] =
    useAddDeliveryChallanInventorySerialsMutation();

  // Clear selected serials when branch changes — stock is branch-scoped.
  const prevBranchRef = useRef(branchId);
  useEffect(() => {
    if (prevBranchRef.current === branchId) return;
    prevBranchRef.current = branchId;
    setSearch("");
    patchLineItem(form, fieldName, {
      inventorySerialIds: [],
      inventorySerialOptions: [],
    });
  }, [branchId, fieldName, form]);

  const {
    data: serialRes,
    isFetching,
    isError: serialSearchError,
  } = useSearchInventorySerialsQuery(
    {
      search: debounced || undefined,
      status: "IN_STOCK",
      branchId: branchId || undefined,
      productId: productId || undefined,
      limit: 50,
    },
    { skip: !productId || !branchId || serialMode === "manual" },
  );

  const hits = serialRes?.data ?? [];
  const savedRaw = Form.useWatch([
    "lineItems",
    fieldName,
    "inventorySerialOptions",
  ]);
  const savedOptions = Array.isArray(savedRaw) ? savedRaw : [];
  const optionsById = new Map(
    [...savedOptions, ...hits].map((s) => [s.id, s]),
  );

  const registerSerials = async (numbers) => {
    if (!branchId) {
      notify("error", { message: "Select a branch first" });
      return false;
    }
    if (!productId) {
      notify("error", { message: "Select a product first" });
      return false;
    }
    if (!numbers.length) {
      notify("error", { message: "Enter at least one serial number" });
      return false;
    }
    try {
      const result = await addSerials({
        productId,
        branchId,
        serialNumbers: numbers,
      }).unwrap();
      const created = result?.data?.serials ?? [];
      const current = form.getFieldValue(["lineItems", fieldName]) ?? {};
      const nextOptions = [
        ...(current.inventorySerialOptions ?? []),
        ...created,
      ];
      const nextIds = [
        ...new Set([
          ...(current.inventorySerialIds ?? []),
          ...created.map((s) => s.id),
        ]),
      ];
      patchLineItem(form, fieldName, {
        inventorySerialOptions: nextOptions,
        inventorySerialIds: nextIds,
        serialMode: "inventory",
        manualSerialText: "",
      });
      notify("success", {
        message: "Serials registered to inventory",
        description: "They are selected on this line for the chosen branch.",
      });
      return true;
    } catch (err) {
      notify("error", {
        message: "Could not add serials",
        description: Helpers.errorHandler(err),
      });
      return false;
    }
  };

  const onAdd = async () => {
    const numbers = parseSerialLines(serialText);
    const ok = await registerSerials(numbers);
    if (ok) {
      setSerialText("");
      setAddOpen(false);
    }
  };

  return (
    <>
      <style>{`
        .dc-inventory-serial-select.ant-select-multiple .ant-select-selector {
          min-height: 88px !important;
          padding-block: 10px !important;
          align-items: flex-start !important;
        }
        .dc-inventory-serial-select.ant-select-multiple .ant-select-selection-overflow {
          gap: 6px;
        }
        .dc-inventory-serial-select .ant-select-selection-item {
          font-size: 14px;
          line-height: 24px;
          height: 28px;
          margin-block: 2px;
        }
        .dc-inventory-serial-select .ant-select-selection-placeholder {
          font-size: 15px;
          inset-inline-start: 12px !important;
        }
        .dc-inventory-serial-select .ant-select-selection-search-input {
          font-size: 15px !important;
        }
      `}</style>
      <Form.Item name={[fieldName, "serialMode"]} label="Serials">
        <Radio.Group disabled={disabled} size="large">
          <Radio.Button value="inventory">From inventory</Radio.Button>
          <Radio.Button value="manual">On challan only</Radio.Button>
        </Radio.Group>
      </Form.Item>
      {serialMode !== "manual" ? (
        <Space direction="vertical" style={{ width: "100%" }} size={10}>
          <Form.Item
            name={[fieldName, "inventorySerialIds"]}
            label="Inventory serials"
            rules={[
              {
                validator: async (_, value) => {
                  if (!branchId) {
                    throw new Error("Select a branch first");
                  }
                  const line =
                    form.getFieldValue(["lineItems", fieldName]) ?? {};
                  const qty = Number(line.quantity) || 0;
                  const ids = Array.isArray(value) ? value : [];
                  const requires =
                    line.requireSerialNumbers !== false && Boolean(productId);

                  if (requires && ids.length === 0) {
                    throw new Error("Select at least one inventory serial");
                  }
                  if (ids.length > 0 && qty > 0 && ids.length !== qty) {
                    throw new Error(
                      `Select ${qty} serial${qty === 1 ? "" : "s"} to match quantity`,
                    );
                  }
                  if (new Set(ids).size !== ids.length) {
                    throw new Error("Duplicate inventory serials are not allowed");
                  }
                },
              },
            ]}
            extra={
              !branchId
                ? "Select a branch above first — serials are stocked per branch"
                : serialSearchError
                  ? "Could not load serials — check branch and permissions"
                  : "Search and select in-stock serials for this product at the selected branch"
            }
            validateStatus={serialSearchError ? "error" : undefined}
            dependencies={[
              ["lineItems", fieldName, "quantity"],
              ["lineItems", fieldName, "productId"],
              ["lineItems", fieldName, "requireSerialNumbers"],
              "branchId",
            ]}
          >
            <Select
              mode="multiple"
              size="large"
              showSearch
              allowClear
              filterOption={false}
              listHeight={480}
              optionFilterProp="label"
              maxTagCount="responsive"
              popupMatchSelectWidth
              dropdownStyle={{ minWidth: 420, padding: 8 }}
              className="dc-inventory-serial-select"
              style={{ width: "100%", minHeight: 88 }}
              disabled={disabled || !productId || !branchId}
              placeholder={
                !branchId
                  ? "Select a branch first"
                  : productId
                    ? "Type a serial number to search…"
                    : "Select a product first"
              }
              loading={isFetching}
              searchValue={search}
              onSearch={setSearch}
              notFoundContent={
                isFetching
                  ? "Searching…"
                  : serialSearchError
                    ? "Serial search failed"
                    : debounced
                      ? "No in-stock serials found for this product at this branch"
                      : "Type a serial number to search"
              }
              options={[...optionsById.values()].map((s) => ({
                value: s.id,
                label: s.serialNumber,
              }))}
              optionRender={(option) => (
                <div style={{ padding: "6px 0", fontSize: 15, lineHeight: 1.4 }}>
                  {option.label}
                </div>
              )}
              onChange={(ids) => {
                patchLineItem(form, fieldName, {
                  inventorySerialIds: ids,
                  inventorySerialOptions: ids
                    .map((id) => optionsById.get(id))
                    .filter(Boolean),
                });
              }}
            />
          </Form.Item>
          {canAddInventorySerials ? (
            <Button
              size="large"
              disabled={disabled || !productId || !branchId}
              onClick={() => setAddOpen(true)}
            >
              Add serials to inventory
            </Button>
          ) : null}
        </Space>
      ) : (
        <Space direction="vertical" style={{ width: "100%" }} size={10}>
          <Form.Item
            name={[fieldName, "manualSerialText"]}
            label="Serial numbers"
            extra={
              !branchId
                ? "Select a branch above first"
                : "One per line or comma-separated. Listed on this challan only — not added to inventory."
            }
            dependencies={[
              ["lineItems", fieldName, "quantity"],
              ["lineItems", fieldName, "productId"],
              ["lineItems", fieldName, "requireSerialNumbers"],
              "branchId",
            ]}
            rules={[
              {
                validator: async (_, value) => {
                  if (!branchId) {
                    throw new Error("Select a branch first");
                  }
                  const line =
                    form.getFieldValue(["lineItems", fieldName]) ?? {};
                  const qty = Number(line.quantity) || 0;
                  const nums = parseSerialLines(value);
                  const requires =
                    line.requireSerialNumbers !== false && Boolean(productId);

                  if (requires && nums.length === 0) {
                    throw new Error("Enter at least one serial number");
                  }
                  if (nums.length > 0 && qty > 0 && nums.length !== qty) {
                    throw new Error(
                      `Enter ${qty} serial${qty === 1 ? "" : "s"} to match quantity`,
                    );
                  }
                  const lower = nums.map((n) => n.toLowerCase());
                  if (new Set(lower).size !== lower.length) {
                    throw new Error("Duplicate serial numbers are not allowed");
                  }
                },
              },
            ]}
          >
            <TextArea
              rows={6}
              disabled={disabled || !branchId}
              placeholder="Paste or type serial numbers…"
              style={{ fontSize: 15, minHeight: 120 }}
            />
          </Form.Item>
        </Space>
      )}
      <Modal
        title="Add serials to inventory"
        open={addOpen}
        onCancel={() => setAddOpen(false)}
        onOk={onAdd}
        confirmLoading={adding}
        okText="Add"
        width={560}
      >
        <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
          These serials will be created as in-stock for the selected branch,
          then attached to this line.
        </Text>
        <TextArea
          rows={8}
          value={serialText}
          onChange={(e) => setSerialText(e.target.value)}
          placeholder="Paste serial numbers, one per line"
          style={{ fontSize: 15 }}
        />
      </Modal>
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
  const [form] = Form.useForm();
  const {
    branches,
    createBranchId,
    membershipError,
  } = useBranch();
  const [customerSeed, setCustomerSeed] = useState(null);
  const formBranchId = Form.useWatch("branchId", form);
  const prevFormBranchRef = useRef(null);

  const { data: settingsRes } = useGetQuotationSettingsQuery();
  const settings = settingsRes?.data;
  const { data: dcSettingsRes } = useGetDeliveryChallanSettingsQuery();
  const dcSettings = dcSettingsRes?.data;
  const appliedDcDefaults = useRef(false);
  const { data: nextNoRes } = useGetNextDeliveryChallanNoQuery(
    { branchId: formBranchId },
    { skip: isEdit || !formBranchId || membershipError },
  );
  const { data: existingRes, isLoading } = useGetDeliveryChallanByIdQuery(id, {
    skip: !isEdit,
  });
  const [createDc, { isLoading: creating }] = useCreateDeliveryChallanMutation();
  const [updateDc, { isLoading: updating }] = useUpdateDeliveryChallanMutation();

  const existing = existingRes?.data;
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
    if (isEdit || !dcSettings || appliedDcDefaults.current) return;
    appliedDcDefaults.current = true;
    const line = form.getFieldValue("lineItems")?.[0] ?? {};
    form.setFieldsValue({
      branchId: form.getFieldValue("branchId") || createBranchId || undefined,
      transportMode:
        form.getFieldValue("transportMode") || dcSettings.defaultTransportMode,
      addWarranty: Boolean(dcSettings.defaultAddWarranty),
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

  // When branch changes on create, refresh suggested DC no and clear line serials.
  useEffect(() => {
    if (isEdit || !formBranchId) return;
    if (prevFormBranchRef.current === formBranchId) return;
    const isFirst = prevFormBranchRef.current == null;
    prevFormBranchRef.current = formBranchId;
    if (isFirst) return;

    const lines = form.getFieldValue("lineItems") ?? [];
    form.setFieldsValue({
      lineItems: lines.map((line) => ({
        ...line,
        inventorySerialIds: [],
        inventorySerialOptions: [],
        manualSerialText: "",
      })),
    });
  }, [isEdit, formBranchId, form]);

  useEffect(() => {
    if (isEdit || !nextNoRes?.data?.dcNo || !formBranchId) return;
    form.setFieldsValue({ dcNo: nextNoRes.data.dcNo });
  }, [isEdit, formBranchId, nextNoRes, form]);

  useEffect(() => {
    if (!existing) return;
    setCustomerSeed(existing.customer ?? null);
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
      addWarranty: existing.addWarranty,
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
        const inv = (line.serials ?? []).filter((s) => s.inventorySerialId);
        const manual = (line.serials ?? []).filter((s) => !s.inventorySerialId);
        return {
          ...EMPTY_DC_LINE,
          productId: line.productId,
          description: line.description,
          sku: line.sku,
          hsnSac: line.hsnSac,
          uom: line.uom,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          remark: line.remark,
          remarkOther: line.remarkOther,
          serialMode: inv.length ? "inventory" : "manual",
          inventorySerialIds: inv.map((s) => s.inventorySerialId),
          inventorySerialOptions: inv.map((s) => ({
            id: s.inventorySerialId,
            serialNumber: s.serialNumber,
          })),
          manualSerialText: manual.map((s) => s.serialNumber).join("\n"),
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
        description: "Branch is required so serials and stock stay correct.",
      });
      return;
    }

    const payload = {
      dcNo: values.dcNo.trim(),
      customerId: values.customerId,
      // Branch is set only on create; edit keeps the challan's existing branch.
      ...(isEdit ? {} : { branchId: values.branchId }),
      challanDate: toDcDatePayload(values.challanDate),
      customerPoNumber: values.customerPoNumber || null,
      customerPoDate: values.customerPoDate
        ? toDcDatePayload(values.customerPoDate)
        : null,
      transportMode: values.transportMode || null,
      addWarranty: Boolean(values.addWarranty),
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
      lineItems: mapDcLineItemsPayload(values.lineItems),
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
    return (
      <AppLayout>
        <PageEmpty title="Delivery challan not found" />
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
                        isEdit
                          ? "Branch is fixed after create (serials and stock are branch-scoped)"
                          : "DC number and inventory serials use this branch"
                      }
                    >
                      <Select
                        size="large"
                        showSearch
                        optionFilterProp="label"
                        placeholder="Select branch"
                        options={branchOptions}
                        disabled={isEdit || formLocked}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item
                      name="dcNo"
                      label="DC No"
                      rules={[{ required: true, message: "Enter DC number" }]}
                    >
                      <Input
                        size="large"
                        placeholder="DC-0001"
                        disabled={formLocked && !isDispatchedDcNoEdit}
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
                      applyCustomerToForm(form, customer)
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
                <Form.List name="lineItems">
                  {(fields, { add, remove, move }) => (
                    <Space direction="vertical" style={{ width: "100%" }} size="middle">
                      {fields.map((field, index) => (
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
                                {fields.length > 1 ? (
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
                          <LineProductField
                            fieldName={field.name}
                            disabled={formLocked}
                          />
                          <Form.Item
                            name={[field.name, "description"]}
                            label="Item name"
                            rules={[{ required: true, message: "Enter item name" }]}
                          >
                            <TextArea rows={2} />
                          </Form.Item>
                          <Row gutter={12}>
                            <Col xs={12} md={6}>
                              <Form.Item
                                name={[field.name, "quantity"]}
                                label="Qty"
                                rules={[
                                  { required: true, message: "Enter quantity" },
                                  {
                                    type: "number",
                                    min: 0.01,
                                    message: "Quantity must be greater than 0",
                                  },
                                ]}
                              >
                                <InputNumber
                                  size="large"
                                  min={0.01}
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
                                <UomSelect />
                              </Form.Item>
                            </Col>
                            <Col xs={12} md={6}>
                              <Form.Item name={[field.name, "sku"]} label="SKU / HSN">
                                <Input size="large" />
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
                          />
                        </Card>
                      ))}
                      {!formLocked ? (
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
                    </Space>
                  )}
                </Form.List>
                <Form.Item
                  name="addWarranty"
                  label="Add warranty on dispatch (Regular Sales + inventory serials)"
                  valuePropName="checked"
                  style={{ marginTop: 16 }}
                >
                  <Switch />
                </Form.Item>
              </Card>

              <Space>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={creating || updating}
                  style={{ background: BRAND }}
                  disabled={formLocked && !isDispatchedDcNoEdit}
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
        )}
      </PageShell>
    </AppLayout>
  );
}
