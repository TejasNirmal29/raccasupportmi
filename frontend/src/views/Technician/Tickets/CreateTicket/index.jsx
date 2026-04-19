import React, { useMemo, useState, useEffect } from "react";
import { Form, Input, Select, Button, Row, Col, Typography, Tag } from "antd";
import { useNavigate } from "react-router-dom";
import {
  SearchOutlined,
  PhoneOutlined,
  MailOutlined,
  UserOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";

// Layouts & Hooks
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import { useCreateTicketMutation } from "@redux/api/ticketApi";
import { useGetServiceOptionsQuery } from "@redux/api/serviceApi";
import { useSearchCustomersQuery } from "@redux/api/customerApi";

const { Text, Title } = Typography;
const { TextArea } = Input;

const BRAND_COLOR = "#701a40";

// --- Sub-components for Cleanliness ---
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

// --- Main Component ---
export default function TechnicianCreateTicket() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showOther, setShowOther] = useState(false);

  // Debounce Search
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(searchTerm), 400);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // API Queries
  const { data: serviceRes } = useGetServiceOptionsQuery();
  const { data: customerRes, isFetching: isSearching } =
    useSearchCustomersQuery(
      { q: debouncedSearch, limit: 10 },
      { skip: debouncedSearch.length < 2 },
    );
  const [createTicket, { isLoading: isSubmitting }] = useCreateTicketMutation();

  const categoryOptions = useMemo(
    () => serviceRes?.data?.map((s) => ({ label: s.name, value: s.id })) || [],
    [serviceRes],
  );

  const handleCustomerSelect = (id) => {
    const customer = customerRes?.data?.find((c) => c.id === id);
    if (customer) {
      setSelectedCustomer(customer);
      form.setFieldValue("serviceLocation", customer.city || "");
    }
  };

  const onFinish = async (values) => {
    try {
      await createTicket(values).unwrap();
      notify("success", { message: "Support Ticket Raised Successfully" });
      navigate("/technician/all-calls");
    } catch (err) {
      notify("error", {
        message: "Failed to create ticket",
        description: err.data?.message || "Something went wrong",
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Raise Support Ticket"
        subtitle="Log a new service request for a client"
        backPath="/technician/home"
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
                onChange={handleCustomerSelect}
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

            <div
              style={{ height: 1, background: "#f3f4f6", margin: "24px 0" }}
            />

            <SectionLabel>Issue Details</SectionLabel>
            <Row gutter={16}>
              <Col span={24}>
                <Form.Item
                  name="issueBrief"
                  label="Short Summary"
                  rules={[{ required: true, min: 5, max: 100 }]}
                >
                  <Input
                    placeholder="e.g., Water purifier leaking"
                    style={{ height: 44, borderRadius: 8 }}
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
                    placeholder="Select product type"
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
                      placeholder="What specific model/product?"
                      style={{ height: 44, borderRadius: 8 }}
                    />
                  </Form.Item>
                </Col>
              )}
            </Row>

            <div
              style={{ height: 1, background: "#f3f4f6", margin: "24px 0" }}
            />

            <SectionLabel>Location & Contact</SectionLabel>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="serviceLocation" label="Service City">
                  <Input
                    prefix={<EnvironmentOutlined />}
                    placeholder="Pune, Mumbai..."
                    style={{ height: 44, borderRadius: 8 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="secondaryPhone"
                  label="On-Site Mobile No."
                  rules={[
                    {
                      pattern: /^[6-9]\d{9}$/,
                      message: "Enter valid 10-digit number",
                    },
                  ]}
                >
                  <Input
                    prefix={<PhoneOutlined />}
                    placeholder="Alternate contact"
                    style={{ height: 44, borderRadius: 8 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="description"
              label="Detailed Complaint Notes"
              rules={[{ required: true, min: 10 }]}
            >
              <TextArea
                rows={4}
                placeholder="Mention specific details about the issue..."
                showCount
                maxLength={500}
                style={{ borderRadius: 8 }}
              />
            </Form.Item>

            {/* Footer Actions */}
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
                style={{ borderRadius: 8 }}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                size="large"
                htmlType="submit"
                loading={isSubmitting}
                style={{
                  background: BRAND_COLOR,
                  borderColor: BRAND_COLOR,
                  borderRadius: 8,
                  padding: "0 40px",
                  fontWeight: 600,
                }}
              >
                Submit Ticket
              </Button>
            </div>
          </div>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
