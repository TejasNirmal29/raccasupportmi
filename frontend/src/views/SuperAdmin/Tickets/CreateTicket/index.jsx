import React, { useMemo, useState, useCallback, useEffect } from "react";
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
} from "@ant-design/icons";

// Layouts & Context
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";

// API Hooks
import { useCreateTicketMutation } from "@redux/api/ticketApi";
import { useGetServiceOptionsQuery } from "@redux/api/serviceApi";
import { useGetTechnicianOptionsQuery } from "@redux/api/technicianApi";
import { useSearchCustomersQuery } from "@redux/api/customerApi";

const { Text } = Typography;
const { TextArea } = Input;

const BRAND = "#701a40";

// ─── Custom Debounce Hook ─────────────────────────────────────────────────────
function useDebounce(value, delay = 400) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

// ─── Styled UI Components ─────────────────────────────────────────────────────
const SectionLabel = ({ children }) => (
  <p
    style={{
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "#9ca3af",
      margin: "0 0 16px 0",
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

const Divider = () => (
  <div style={{ height: 1, background: "#f3f4f6", margin: "24px 0" }} />
);

// ─── Main Component ───────────────────────────────────────────────────────────
export default function CreateTicket() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showOther, setShowOther] = useState(false);

  const debouncedSearchTerm = useDebounce(searchTerm, 400);

  // --- API ---
  const { data: serviceRes } = useGetServiceOptionsQuery();
  const { data: techRes } = useGetTechnicianOptionsQuery();
  const { data: customerRes, isFetching: isSearching } =
    useSearchCustomersQuery(
      { q: debouncedSearchTerm, limit: 10 },
      { skip: debouncedSearchTerm.length < 2 },
    );
  const [createTicket, { isLoading: isSubmitting }] = useCreateTicketMutation();

  // --- Transformations ---
  const categoryOptions = useMemo(
    () => serviceRes?.data?.map((s) => ({ label: s.name, value: s.id })) || [],
    [serviceRes],
  );
  const technicianOptions = useMemo(
    () => techRes?.data?.map((t) => ({ label: t.fullName, value: t.id })) || [],
    [techRes],
  );

  // --- Handlers ---
  const handleSelect = (id) => {
    const customer = customerRes?.data?.find((c) => c.id === id);
    if (customer) {
      setSelectedCustomer(customer);
      form.setFieldValue("serviceLocation", customer.city || "");
    }
  };

  const onFinish = async (values) => {
    try {
      // Logic: Explicitly send only ticket fields, no POC data
      const payload = {
        customerId: values.customerId,
        productCategoryId: values.productCategoryId,
        issueBrief: values.issueBrief,
        priority: values.priority,
        description: values.description,
        serviceLocation: values.serviceLocation,
        secondaryPhone: values.secondaryPhone,
        otherProduct: values.otherProduct,
        technicianId: values.technicianId,
      };

      await createTicket(payload).unwrap();
      notify("success", { message: "Service Ticket created" });
      navigate("/super-admin/all-calls");
    } catch (err) {
      notify("error", {
        message: "Failed to create",
        description: err.data?.message,
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Create Ticket"
        subtitle="Fill in the details to create a new ticket"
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
              padding: "32px",
            }}
          >
            {/* 1. Customer Selection */}
            <SectionLabel>Client Selection</SectionLabel>
            <Form.Item
              name="customerId"
              label="Select Customer"
              rules={[{ required: true, message: "Required" }]}
            >
              <Select
                showSearch
                size="large"
                placeholder="Search by company, POC name or email..."
                filterOption={false}
                onSearch={setSearchTerm}
                onChange={handleSelect}
                loading={isSearching}
                optionLabelProp="label"
                suffixIcon={<SearchOutlined />}
                style={{ width: "100%" }}
              >
                {customerRes?.data?.map((c) => (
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
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: 12,
                  marginTop: 16,
                }}
              >
                <InfoChip
                  icon={<UserOutlined />}
                  label="POC Name"
                  value={selectedCustomer.pocName}
                />
                <InfoChip
                  icon={<PhoneOutlined />}
                  label="Primary Phone"
                  value={selectedCustomer.pocPhone}
                />
                <InfoChip
                  icon={<MailOutlined />}
                  label="Email Address"
                  value={selectedCustomer.pocEmail}
                />
              </div>
            )}

            <Divider />

            {/* 2. Ticket Core Details */}
            <SectionLabel>Ticket Information</SectionLabel>
            <Row gutter={16}>
              <Col span={24}>
                <Form.Item
                  name="issueBrief"
                  label="Issue Summary"
                  rules={[{ required: true, min: 5, max: 100 }]}
                >
                  <Input
                    placeholder="Short summary..."
                    maxLength={100}
                    showCount
                    style={{ borderRadius: 10, height: 44 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="productCategoryId"
                  label="Category"
                  rules={[{ required: true }]}
                >
                  <Select
                    options={categoryOptions}
                    placeholder="Select product"
                    style={{ height: 44 }}
                    onChange={(v, opt) =>
                      setShowOther(opt.label.toLowerCase().includes("other"))
                    }
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="priority" label="Urgency">
                  <Select style={{ height: 44 }}>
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
              {showOther && (
                <Col span={24}>
                  <Form.Item
                    name="otherProduct"
                    label="Specify Product"
                    rules={[{ required: true }]}
                  >
                    <Input
                      placeholder="What specific product?"
                      style={{ borderRadius: 10, height: 44 }}
                    />
                  </Form.Item>
                </Col>
              )}
            </Row>

            <Divider />

            {/* 3. Site & Tech Assignment */}
            <SectionLabel>Assignment & Location</SectionLabel>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="serviceLocation" label="Service City">
                  <Input
                    prefix={
                      <EnvironmentOutlined style={{ color: "#9ca3af" }} />
                    }
                    placeholder="Location"
                    style={{ borderRadius: 10, height: 44 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="secondaryPhone"
                  label="On-Site Phone"
                  rules={[
                    { pattern: /^[6-9]\d{9}$/, message: "Invalid number" },
                  ]}
                >
                  <Input
                    prefix={<PhoneOutlined style={{ color: "#9ca3af" }} />}
                    placeholder="Mobile number"
                    maxLength={10}
                    style={{ borderRadius: 10, height: 44 }}
                  />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="technicianId" label="Assign Technician">
                  <Select
                    options={technicianOptions}
                    showSearch
                    allowClear
                    placeholder="Select technician (Optional)"
                    style={{ height: 44 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="description"
              label="Detailed Description"
              rules={[{ required: true, min: 10 }]}
            >
              <TextArea
                rows={4}
                placeholder="Additional notes for the technician..."
                style={{ borderRadius: 10 }}
                maxLength={500}
                showCount
              />
            </Form.Item>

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
                style={{ borderRadius: 10, height: 48, padding: "0 24px" }}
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
                  height: 48,
                  padding: "0 40px",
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
