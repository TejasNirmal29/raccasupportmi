import React, { useState, useMemo } from "react";
import {
  Form,
  Input,
  Button,
  Row,
  Col,
  DatePicker,
  Select,
  Upload,
  InputNumber,
  Typography,
  Spin,
} from "antd";
import {
  UploadOutlined,
  SaveOutlined,
  UserOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  BarcodeOutlined,
  CalendarOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import { warrantyBasePath } from "@helpers/portalPaths";
import ProductSearchSelect from "@components/ProductSearchSelect";
import { useCreateWarrantyMutation } from "@redux/api/warrantyApi";
import { useGetProductCategoryOptionsQuery } from "@redux/api/serviceApi";
import { computeWarrantyExpiry } from "../warrantyUtils";
import dayjs from "dayjs";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";

const { Text } = Typography;
const BRAND = "var(--brand, #701a40)";

// ── Shared mini-components (mirrors CreateTicket style) ───────────────────────

const SectionLabel = ({ children }) => (
  <p
    style={{
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "#9ca3af",
      margin: "0 0 14px 0",
    }}
  >
    {children}
  </p>
);

const InfoChip = ({ icon, label, value }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "10px 14px",
      background: "#f9fafb",
      border: "1px solid #e5e7eb",
      borderRadius: 12,
    }}
  >
    {icon && (
      <span style={{ color: "#9ca3af", fontSize: 14, flexShrink: 0 }}>
        {icon}
      </span>
    )}
    <div style={{ minWidth: 0 }}>
      <div
        style={{
          fontSize: 10,
          color: "#9ca3af",
          fontWeight: 600,
          lineHeight: 1,
          marginBottom: 2,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 13,
          color: value ? "#111827" : "#d1d5db",
          fontWeight: 500,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {value || "—"}
      </div>
    </div>
  </div>
);

const HR = () => (
  <div style={{ height: 1, background: "#f3f4f6", margin: "24px 0" }} />
);

// ── Main component ────────────────────────────────────────────────────────────
export default function WarrantyCreate() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = warrantyBasePath(pathname);
  const [form] = Form.useForm();
  const notify = useNotifier();

  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // ── API ──────────────────────────────────────────────────────────────────────
  const { data: categoryRes, isLoading: loadingCategories } =
    useGetProductCategoryOptionsQuery();

  const [createWarranty, { isLoading: isCreating }] =
    useCreateWarrantyMutation();

  const categoryOptions = useMemo(
    () =>
      (categoryRes?.data ?? []).map((c) => ({ label: c.name, value: c.id })),
    [categoryRes],
  );

  // ── Submit ────────────────────────────────────────────────────────────────────
  const onFinish = async (values) => {
    const formData = new FormData();
    formData.append("customerId", values.customerId);
    if (values.productId) formData.append("productId", values.productId);
    formData.append("productCategoryId", values.productCategoryId);
    formData.append("serialNumber", values.serialNumber?.trim());
    formData.append("startDate", values.startDate.toISOString());
    formData.append("periodYears", values.periodYears ?? 0);
    formData.append("periodMonths", values.periodMonths ?? 0);
    if (values.description)
      formData.append("description", values.description.trim());

    if (values.invoiceFile?.fileList?.length) {
      const fileObj = values.invoiceFile.fileList[0];
      const file = fileObj.originFileObj || fileObj;
      if (file instanceof File) formData.append("invoiceDocument", file);
    }

    try {
      await createWarranty(formData).unwrap();
      notify("success", { message: "Warranty Created Successfully" });
      navigate(base);
    } catch (err) {
      notify("error", {
        message: "Create Failed",
        description: err?.data?.message || "Check your inputs and try again",
      });
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <PageShell
        title="Add New Warranty"
        subtitle="Create a new product warranty record"
        backPath={base}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ periodYears: 1, periodMonths: 0 }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 16,
              border: "1px solid #e5e7eb",
              padding: 32,
            }}
          >
            {/* ── 1. Client Selection ──────────────────────────────────────── */}
            <SectionLabel>Client Selection</SectionLabel>

            <Form.Item
              name="customerId"
              label="Select Customer"
              rules={[{ required: true, message: "Please select a customer" }]}
            >
              <CustomerSearchSelect
                onSelect={(id, customer) => setSelectedCustomer(customer)}
              />
            </Form.Item>

            {/* Customer detail chips — shown after selection */}
            {selectedCustomer && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 10,
                  marginBottom: 8,
                }}
              >
                <InfoChip
                  icon={<UserOutlined />}
                  label="POC Name"
                  value={selectedCustomer.pocName}
                />
                <InfoChip
                  icon={<PhoneOutlined />}
                  label="Phone"
                  value={customerContactPhone(selectedCustomer) || selectedCustomer.phone}
                />
                <InfoChip
                  icon={<MailOutlined />}
                  label="Email"
                  value={selectedCustomer.pocEmail}
                />
                <InfoChip
                  icon={<EnvironmentOutlined />}
                  label="City"
                  value={selectedCustomer.city}
                />
                <InfoChip
                  icon={<UserOutlined />}
                  label="Company Name"
                  value={selectedCustomer.companyName}
                />
                <InfoChip
                  label="Customer Category"
                  value={selectedCustomer.category?.name}
                />
                <InfoChip
                  label="Customer Type"
                  value={selectedCustomer.customerType?.name}
                />
                <div
                  title={
                    selectedCustomer.productCategories
                      ?.map((pc) => pc.name)
                      .join(", ") || "—"
                  }
                >
                  <InfoChip
                    label="Product Categories"
                    value={
                      selectedCustomer.productCategories
                        ?.map((pc) => pc.name)
                        .join(", ") || "—"
                    }
                  />
                </div>
              </div>
            )}

            <HR />

            {/* ── 2. Product & Category ────────────────────────────────────── */}
            <SectionLabel>Product & Category</SectionLabel>

            <Form.Item name="productId" label="Catalog product (optional)">
              <ProductSearchSelect
                placeholder="Search product to pre-fill category & warranty…"
                onSelect={(_id, product) => {
                  if (!product) return;
                  const patch = { productId: product.id };
                  if (product.productCategoryId) {
                    patch.productCategoryId = product.productCategoryId;
                  }
                  if (product.defaultWarrantyMonths != null) {
                    const total = Number(product.defaultWarrantyMonths);
                    patch.periodYears = Math.floor(total / 12);
                    patch.periodMonths = total % 12;
                  }
                  form.setFieldsValue(patch);
                }}
              />
            </Form.Item>

            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="productCategoryId"
                  label="Product Category"
                  rules={[
                    { required: true, message: "Please select a category" },
                  ]}
                >
                  <Select
                    size="large"
                    placeholder="Select category"
                    loading={loadingCategories}
                    options={categoryOptions}
                  />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="serialNumber"
                  label="Serial Number"
                  rules={[
                    { required: true, message: "Serial number is required" },
                  ]}
                >
                  <Input
                    size="large"
                    prefix={<BarcodeOutlined style={{ color: "#9ca3af" }} />}
                    placeholder="e.g. SN-20240512-001"
                    style={{ borderRadius: 10 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            <HR />

            {/* ── 3. Warranty Duration ─────────────────────────────────────── */}
            <SectionLabel>Warranty Duration</SectionLabel>

            <Row gutter={16}>
              <Col xs={24} md={8}>
                <Form.Item
                  name="startDate"
                  label="Start Date"
                  rules={[
                    { required: true, message: "Start date is required" },
                  ]}
                >
                  <DatePicker
                    size="large"
                    style={{ width: "100%", borderRadius: 10 }}
                    suffixIcon={
                      <CalendarOutlined style={{ color: "#9ca3af" }} />
                    }
                  />
                </Form.Item>
              </Col>

              <Col xs={24} md={8}>
                <Form.Item name="periodYears" label="Period (Years)">
                  <InputNumber
                    size="large"
                    min={0}
                    max={20}
                    style={{ width: "100%", borderRadius: 10 }}
                    addonAfter={
                      <span style={{ fontSize: 12, color: "#6b7280" }}>
                        yrs
                      </span>
                    }
                  />
                </Form.Item>
              </Col>

              <Col xs={24} md={8}>
                <Form.Item name="periodMonths" label="Period (Months)">
                  <InputNumber
                    size="large"
                    min={0}
                    max={11}
                    style={{ width: "100%", borderRadius: 10 }}
                    addonAfter={
                      <span style={{ fontSize: 12, color: "#6b7280" }}>mo</span>
                    }
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item noStyle shouldUpdate>
              {() => {
                const start = form.getFieldValue("startDate");
                const years = form.getFieldValue("periodYears") ?? 0;
                const months = form.getFieldValue("periodMonths") ?? 0;
                const expiry = computeWarrantyExpiry(start, years, months);
                if (!expiry) return null;
                return (
                  <Text
                    type="secondary"
                    style={{ display: "block", marginTop: -8, marginBottom: 16 }}
                  >
                    Expires on{" "}
                    <Text strong>{expiry.format("DD-MMM-YYYY")}</Text>
                    {expiry.isBefore(dayjs(), "day")
                      ? " (already past — check dates)"
                      : ""}
                  </Text>
                );
              }}
            </Form.Item>

            <HR />

            {/* ── 4. Notes & Documents ─────────────────────────────────────── */}
            <SectionLabel>Notes & Documents</SectionLabel>

            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="description" label="Notes / Description">
                  <Input.TextArea
                    rows={4}
                    placeholder="Add any additional details about this warranty…"
                    maxLength={500}
                    showCount
                    style={{ borderRadius: 10 }}
                  />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="invoiceFile"
                  label="Invoice Document"
                  rules={[
                    {
                      validator: (_, value) => {
                        if (
                          value?.fileList?.length > 0 &&
                          ![
                            "application/pdf",
                            "image/jpeg",
                            "image/png",
                          ].includes(value.fileList[0].type)
                        ) {
                          return Promise.reject(
                            new Error("Only PDF or image files are allowed"),
                          );
                        }
                        return Promise.resolve();
                      },
                    },
                    {
                      required: true,
                      message: "Please upload the invoice document",
                    },
                  ]}
                >
                  <Upload
                    beforeUpload={() => false}
                    maxCount={1}
                    accept=".pdf,image/*"
                  >
                    <Button
                      size="large"
                      icon={<UploadOutlined />}
                      style={{ borderRadius: 10 }}
                    >
                      Upload Invoice (PDF / Image)
                    </Button>
                  </Upload>
                </Form.Item>
              </Col>
            </Row>

            {/* ── Actions ──────────────────────────────────────────────────── */}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 12,
                marginTop: 32,
                borderTop: "1px solid #f3f4f6",
                paddingTop: 24,
              }}
            >
              <Button
                size="large"
                onClick={() => navigate(base)}
                style={{ borderRadius: 10, height: 46 }}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                size="large"
                htmlType="submit"
                loading={isCreating}
                icon={<SaveOutlined />}
                style={{
                  background: BRAND,
                  borderColor: BRAND,
                  borderRadius: 10,
                  height: 46,
                  padding: "0 36px",
                  fontWeight: 600,
                }}
              >
                Save Warranty
              </Button>
            </div>
          </div>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
