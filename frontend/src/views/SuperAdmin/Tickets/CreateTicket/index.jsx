// src/views/SuperAdmin/Tickets/CreateTicket.jsx
import React, { useMemo, useState, useEffect } from "react";
import {
  Form,
  Input,
  Select,
  Button,
  Row,
  Col,
  Typography,
  Tag,
  Spin,
} from "antd";
import { useNavigate } from "react-router-dom";
import {
  SearchOutlined,
  PhoneOutlined,
  MailOutlined,
  UserOutlined,
  EnvironmentOutlined,
  BarcodeOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  ClockCircleFilled,
  LoadingOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import { useCreateTicketMutation } from "@redux/api/ticketApi";
import { useLazyLookupWarrantyQuery } from "@redux/api/warrantyApi";
import {
  useGetProductCategoryOptionsQuery,
  useGetIssueTypeOptionsQuery,
  useGetJobTypeOptionsQuery,
} from "@redux/api/serviceApi";
import { useGetTechnicianOptionsQuery } from "@redux/api/technicianApi";
import { useSearchCustomersQuery } from "@redux/api/customerApi";
import Helpers from "@helpers/common";
import { useDebounce } from "use-debounce";

const { Text } = Typography;
const { TextArea } = Input;
const BRAND = "#701a40";

// ── Warranty status config ────────────────────────────────────────────────────
const WARRANTY_STATUS = {
  ACTIVE: {
    icon: <CheckCircleFilled />,
    color: "#16a34a",
    bg: "#f0fdf4",
    border: "#bbf7d0",
    label: "Active",
  },
  EXPIRED: {
    icon: <CloseCircleFilled />,
    color: "#dc2626",
    bg: "#fef2f2",
    border: "#fecaca",
    label: "Expired",
  },
  EXPIRING_SOON: {
    icon: <ClockCircleFilled />,
    color: "#d97706",
    bg: "#fffbeb",
    border: "#fde68a",
    label: "Expiring Soon",
  },
};

// ── Tiny components ───────────────────────────────────────────────────────────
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
    <span style={{ color: "#9ca3af", fontSize: 14 }}>{icon}</span>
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

// ── Warranty Banner ───────────────────────────────────────────────────────────
const WarrantyBanner = ({ data, isLoading, notFound }) => {
  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          background: "#f9fafb",
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          marginTop: 8,
          color: "#6b7280",
          fontSize: 13,
        }}
      >
        <LoadingOutlined style={{ fontSize: 15 }} spin />
        Looking up warranty…
      </div>
    );
  }

  if (notFound) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          background: "#fafafa",
          border: "1px dashed #d1d5db",
          borderRadius: 12,
          marginTop: 8,
          color: "#9ca3af",
          fontSize: 13,
        }}
      >
        <CloseCircleFilled style={{ color: "#d1d5db" }} />
        No warranty record found for this serial number.
      </div>
    );
  }

  if (!data) return null;

  const cfg = WARRANTY_STATUS[data.status] ?? WARRANTY_STATUS.ACTIVE;
  const expiry = data.expiresAt
    ? new Date(data.expiresAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "12px 18px",
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius: 12,
        marginTop: 8,
      }}
    >
      <span style={{ color: cfg.color, fontSize: 18 }}>{cfg.icon}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: cfg.color }}>
          Warranty {cfg.label}
          {data.warrantyNo && (
            <span style={{ fontWeight: 400, color: "#6b7280", marginLeft: 8 }}>
              #{data.warrantyNo}
            </span>
          )}
        </div>
        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
          {data.productCategory?.name && (
            <span style={{ marginRight: 12 }}>
              Category:{" "}
              <strong style={{ color: "#374151" }}>
                {data.productCategory.name}
              </strong>
            </span>
          )}
          {expiry && (
            <span>
              {data.status === "EXPIRED" ? "Expired" : "Expires"}:{" "}
              <strong style={{ color: "#374151" }}>{expiry}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Main component ────────────────────────────────────────────────────────────
export default function AdminCreateTicket() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch] = useDebounce(searchTerm, 400);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [isOtherCategory, setIsOtherCategory] = useState(false);
  const [isOtherIssue, setIsOtherIssue] = useState(false);
  const [isOtherJobType, setIsOtherJobType] = useState(false);

  // Serial number state with debounce
  const [serial, setSerial] = useState("");
  const [debouncedSerial] = useDebounce(serial, 600);

  // Warranty lookup result state
  const [warrantyResult, setWarrantyResult] = useState(null); // null | data | "NOT_FOUND"

  // ...existing code...

  // ── API ──────────────────────────────────────────────────────────────────────
  const { data: categoryRes } = useGetProductCategoryOptionsQuery();
  const { data: jobTypeRes } = useGetJobTypeOptionsQuery();
  const { data: techRes } = useGetTechnicianOptionsQuery();
  const { data: issueTypeRes } = useGetIssueTypeOptionsQuery(
    { productCategoryId: selectedCategoryId },
    { skip: !selectedCategoryId },
  );
  const { data: customerRes, isFetching: isSearching } =
    useSearchCustomersQuery(
      { q: debouncedSearch, limit: 10 },
      { skip: debouncedSearch.length < 2 },
    );
  const [createTicket, { isLoading: isSubmitting }] = useCreateTicketMutation();
  const [lookupWarranty, { isFetching: isLookingUp }] =
    useLazyLookupWarrantyQuery();

  // ── Auto-lookup warranty when both customerId + serial are ready ─────────────
  // In SuperAdmin/CreateTicket.jsx
  // Add debouncedSearch or selectedCustomer as a trigger so
  // lookup re-fires when customer changes with serial already entered

  useEffect(() => {
    const customerId = form.getFieldValue("customerId");

    if (!debouncedSerial || !customerId) {
      setWarrantyResult(null);
      return;
    }

    let cancelled = false;

    lookupWarranty({ serialNumber: debouncedSerial, customerId })
      .unwrap()
      .then((res) => {
        if (!cancelled) setWarrantyResult(res?.data ?? "NOT_FOUND");
      })
      .catch(() => {
        if (!cancelled) setWarrantyResult("NOT_FOUND");
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSerial, selectedCustomer]); // ← add selectedCustomer here

  // ── Options ──────────────────────────────────────────────────────────────────
  const categoryOptions = useMemo(
    () =>
      (categoryRes?.data ?? []).map((c) => ({
        label: c.name,
        value: c.id,
        isOther: c.isOther,
      })),
    [categoryRes],
  );

  const issueTypeOptions = useMemo(
    () =>
      (issueTypeRes?.data ?? []).map((i) => ({
        label: i.name,
        value: i.id,
        isOther: i.isOther,
      })),
    [issueTypeRes],
  );
  const jobTypeOptions = useMemo(
    () =>
      (jobTypeRes?.data ?? []).map((j) => ({
        label: j.name,
        value: j.id,
        isOther: j.isOther,
      })),
    [jobTypeRes],
  );
  const techOptions = useMemo(
    () =>
      (techRes?.data ?? []).map((t) => ({ label: t.fullName, value: t.id })),
    [techRes],
  );

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleCustomerSelect = (id) => {
    const c = customerRes?.data?.find((x) => x.id === id);
    if (c) {
      setSelectedCustomer(c);
      form.setFieldValue("serviceLocation", c.city || "");
    }
    // Re-trigger warranty lookup if serial already typed
    if (serial) setWarrantyResult(null);
  };

  const handleCustomerClear = () => {
    setSelectedCustomer(null);
    setWarrantyResult(null);
  };

  const handleCategoryChange = (val, opt) => {
    setSelectedCategoryId(val);
    setIsOtherCategory(!!opt?.isOther);
    form.setFieldsValue({
      issueTypeId: undefined,
      otherIssue: undefined,
      otherProduct: undefined,
    });
    setIsOtherIssue(false);
  };

  const handleJobTypeChange = (_, opt) => {
    setIsOtherJobType(!!opt?.isOther);
    form.setFieldValue("otherJobType", undefined);
  };

  const handleIssueTypeChange = (_, opt) => {
    setIsOtherIssue(!!opt?.isOther);
    form.setFieldValue("otherIssue", undefined);
  };

  const handleSerialChange = (e) => {
    const val = e.target.value;
    setSerial(val);
    form.setFieldValue("serialNumber", val);
    if (!val) setWarrantyResult(null);
  };

  const onFinish = async (values) => {
    try {
      await createTicket({
        customerId: values.customerId,
        productCategoryId: values.productCategoryId,
        jobTypeId: values.jobTypeId,
        issueTypeId: values.issueTypeId || undefined,
        otherIssue: values.otherIssue || undefined,
        otherProduct: values.otherProduct || undefined,
        otherJobType: values.otherJobType || undefined,
        serialNumber: values.serialNumber || undefined,
        issueBrief: values.issueBrief,
        description: values.description || undefined,
        priority: values.priority,
        serviceLocation: values.serviceLocation || undefined,
        secondaryPhone: values.secondaryPhone || undefined,
        technicianId: values.technicianId || undefined,
      }).unwrap();
      notify("success", {
        message: "Ticket created successfully",
        description: "You will be notified when a technician is assigned.",
      });
      navigate("/super-admin/all-calls");
    } catch (err) {
      notify("error", {
        message: "Failed to create ticket",
        description: Helpers.errorHandler(err),
      });
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <PageShell
        title="Create Ticket"
        subtitle="Fill in the details to raise a new service ticket"
        backPath="/super-admin/all-calls"
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ priority: "NORMAL" }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 16,
              border: "1px solid #e5e7eb",
              padding: 32,
            }}
          >
            {/* 1 ── Customer ─────────────────────────────────────────────────── */}
            <SectionLabel>Client Selection</SectionLabel>
            <Form.Item
              name="customerId"
              label="Search Customer"
              rules={[{ required: true, message: "Required" }]}
            >
              <Select
                showSearch
                size="large"
                filterOption={false}
                placeholder="Search by company, POC name or phone…"
                suffixIcon={<SearchOutlined />}
                onSearch={setSearchTerm}
                onChange={handleCustomerSelect}
                onClear={handleCustomerClear}
                allowClear
                loading={isSearching}
                optionLabelProp="label"
              >
                {(customerRes?.data ?? []).map((c) => (
                  <Select.Option key={c.id} value={c.id} label={c.companyName}>
                    <div style={{ padding: "4px 0" }}>
                      <Text strong style={{ color: "#111827" }}>
                        {c.companyName}
                      </Text>
                      <div style={{ fontSize: 12, color: "#6b7280" }}>
                        {c.pocName} • {c.pocPhone} • {c.city}
                      </div>
                    </div>
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>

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
                  value={selectedCustomer.pocPhone}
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
                  icon={<span style={{ fontWeight: 600 }}>🏷️</span>}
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

            {/* 2 ── Category + Issue Type ────────────────────────────────────── */}
            <SectionLabel>Product & Issue</SectionLabel>
            <Row gutter={16}>
              {/* Product Category */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="productCategoryId"
                  label="Product Category"
                  rules={[{ required: true, message: "Required" }]}
                >
                  <Select
                    size="large"
                    placeholder="Select category"
                    options={categoryOptions}
                    onChange={handleCategoryChange}
                  />
                </Form.Item>
              </Col>

              {/* Other Product — shown only when category isOther */}
              {isOtherCategory && (
                <Col xs={24} md={12}>
                  <Form.Item
                    name="otherProduct"
                    label="Specify Product"
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input
                      size="large"
                      placeholder="What specific product?"
                      style={{ borderRadius: 10 }}
                    />
                  </Form.Item>
                </Col>
              )}

              {/* Issue Type */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="issueTypeId"
                  label="Issue Type"
                  rules={[{ required: true, message: "Required" }]}
                >
                  <Select
                    size="large"
                    placeholder={
                      selectedCategoryId
                        ? "Select issue type"
                        : "Select category first"
                    }
                    options={issueTypeOptions}
                    onChange={handleIssueTypeChange}
                    disabled={!selectedCategoryId}
                    allowClear
                  />
                </Form.Item>
              </Col>

              {/* Other Issue — shown only when issueType isOther */}
              {isOtherIssue && (
                <Col xs={24} md={12}>
                  <Form.Item
                    name="otherIssue"
                    label="Specify Issue"
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input
                      size="large"
                      placeholder="Describe the issue…"
                      style={{ borderRadius: 10 }}
                    />
                  </Form.Item>
                </Col>
              )}

              {/* Serial Number + inline warranty result */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="serialNumber"
                  label="Serial Number"
                  tooltip={
                    selectedCustomer
                      ? "Warranty is looked up automatically once a customer is selected"
                      : "Search for a customer to enable warranty lookup"
                  }
                >
                  <Input
                    size="large"
                    prefix={<BarcodeOutlined style={{ color: "#9ca3af" }} />}
                    suffix={
                      isLookingUp ? (
                        <Spin
                          indicator={
                            <LoadingOutlined
                              style={{ fontSize: 14, color: BRAND }}
                              spin
                            />
                          }
                        />
                      ) : null
                    }
                    placeholder={
                      selectedCustomer
                        ? "e.g. SN-20240512-001"
                        : "Select customer first"
                    }
                    style={{ borderRadius: 10 }}
                    value={serial}
                    onChange={handleSerialChange}
                    allowClear
                    onClear={() => {
                      setSerial("");
                      setWarrantyResult(null);
                    }}
                    disabled={!selectedCustomer}
                  />
                </Form.Item>

                {/* Warranty banner lives directly below the serial field */}
                <WarrantyBanner
                  data={warrantyResult !== "NOT_FOUND" ? warrantyResult : null}
                  isLoading={isLookingUp}
                  notFound={warrantyResult === "NOT_FOUND"}
                />
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="jobTypeId"
                  label="Job Type"
                  rules={[{ required: true, message: "Required" }]}
                >
                  <Select
                    size="large"
                    placeholder="Select job type"
                    options={jobTypeOptions}
                    onChange={handleJobTypeChange}
                  />
                </Form.Item>
              </Col>
              {/* Other Job Type — shown only when jobType isOther */}
              {isOtherJobType && (
                <Col xs={24} md={12}>
                  <Form.Item
                    name="otherJobType"
                    label="Specify Job Type"
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input
                      size="large"
                      placeholder="Describe the job type..."
                      style={{ borderRadius: 10 }}
                    />
                  </Form.Item>
                </Col>
              )}
            </Row>

            <HR />

            {/* 3 ── Issue Details ────────────────────────────────────────────── */}
            <SectionLabel>Issue Details</SectionLabel>
            <Row gutter={16}>
              <Col span={24}>
                <Form.Item
                  name="issueBrief"
                  label="Issue Summary"
                  rules={[
                    { required: true, message: "Required" },
                    { min: 5 },
                    { max: 100 },
                  ]}
                >
                  <Input
                    size="large"
                    placeholder="Short summary of the issue…"
                    maxLength={100}
                    showCount
                    style={{ borderRadius: 10 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="priority" label="Priority">
                  <Select size="large">
                    <Select.Option value="LOW">
                      <Tag color="blue">Low</Tag>
                    </Select.Option>
                    <Select.Option value="NORMAL">
                      <Tag color="green">Normal</Tag>
                    </Select.Option>
                    <Select.Option value="HIGH">
                      <Tag color="orange">High</Tag>
                    </Select.Option>
                    <Select.Option value="URGENT">
                      <Tag color="red">Urgent</Tag>
                    </Select.Option>
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="serviceLocation" label="Service Location">
                  <Input
                    size="large"
                    prefix={
                      <EnvironmentOutlined style={{ color: "#9ca3af" }} />
                    }
                    placeholder="City / Address"
                    style={{ borderRadius: 10 }}
                  />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="description" label="Detailed Description">
                  <TextArea
                    rows={4}
                    placeholder="Additional notes for the technician…"
                    maxLength={500}
                    showCount
                    style={{ borderRadius: 10 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            <HR />

            {/* 4 ── Assignment ───────────────────────────────────────────────── */}
            <SectionLabel>Assignment & Contact</SectionLabel>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="technicianId" label="Assign Technician">
                  <Select
                    size="large"
                    showSearch
                    allowClear
                    placeholder="Optional — assign later"
                    options={techOptions}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="secondaryPhone"
                  label="Alternate Contact Number (On Site)"
                  rules={[
                    {
                      pattern: /^[6-9]\d{9}$/,
                      message: "Invalid 10-digit number",
                    },
                  ]}
                >
                  <Input
                    size="large"
                    prefix={<PhoneOutlined style={{ color: "#9ca3af" }} />}
                    placeholder="Alternate contact"
                    maxLength={10}
                    style={{ borderRadius: 10 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            {/* Actions */}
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
                onClick={() => navigate(-1)}
                style={{ borderRadius: 10, height: 46 }}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                size="large"
                htmlType="submit"
                loading={isSubmitting}
                style={{
                  background: BRAND,
                  borderColor: BRAND,
                  borderRadius: 10,
                  height: 46,
                  padding: "0 36px",
                  fontWeight: 600,
                }}
              >
                Create Ticket
              </Button>
            </div>
          </div>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
