// src/views/SuperAdmin/Tickets/EditTicket.jsx
import React, { useEffect, useState, useMemo } from "react";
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
  Result,
} from "antd";
import { useNavigate, useParams } from "react-router-dom";
import {
  SaveOutlined,
  BarcodeOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  ClockCircleFilled,
  LoadingOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import {
  useGetTicketQuery,
  useUpdateTicketMutation,
} from "@redux/api/ticketApi";
import {
  useGetIssueTypeOptionsQuery,
  useGetJobTypeOptionsQuery,
  useGetProductCategoryOptionsQuery,
} from "@redux/api/serviceApi";
import { useLazyLookupWarrantyQuery } from "@redux/api/warrantyApi";
import Helpers from "@helpers/common";
import { useDebounce } from "use-debounce";

const { Text } = Typography;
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
export default function AdminEditTicket() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  // "Other" state for category, issue type, and job type
  const [isOtherCategory, setIsOtherCategory] = useState(false);
  const [isOtherIssue, setIsOtherIssue] = useState(false);
  const [isOtherJobType, setIsOtherJobType] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);

  const [serial, setSerial] = useState("");
  const [debouncedSerial] = useDebounce(serial, 600);
  const [warrantyResult, setWarrantyResult] = useState(null); // null | data | "NOT_FOUND"

  // ── API ──────────────────────────────────────────────────────────────────────
  const { data: ticket, isLoading, isError } = useGetTicketQuery(id);
  const [updateTicket, { isLoading: isSaving }] = useUpdateTicketMutation();
  const [lookupWarranty, { isFetching: isLookingUp }] =
    useLazyLookupWarrantyQuery();

  // Fetch all product categories so the user can change category on edit
  const { data: categoryRes } = useGetProductCategoryOptionsQuery();

  const { data: issueTypeRes } = useGetIssueTypeOptionsQuery(
    { productCategoryId: selectedCategoryId ?? ticket?.productCategoryId },
    { skip: !selectedCategoryId && !ticket?.productCategoryId },
  );
  const { data: jobTypeRes } = useGetJobTypeOptionsQuery();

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

  // ── Populate form once ticket loads ──────────────────────────────────────────
  useEffect(() => {
    if (ticket) {
      form.setFieldsValue({
        priority: ticket.priority,
        issueBrief: ticket.issueBrief,
        description: ticket.description,
        serviceLocation: ticket.serviceLocation,
        secondaryPhone: ticket.secondaryPhone,
        serialNumber: ticket.serialNumber,
        productCategoryId: ticket.productCategoryId,
        issueTypeId: ticket.issueTypeId,
        otherIssue: ticket.otherIssue,
        jobTypeId: ticket.jobTypeId,
        otherProduct: ticket.otherProduct,
        otherJobType: ticket.otherJobType,
      });

      // Seed local state so dropdowns show conditionally
      setSelectedCategoryId(ticket.productCategoryId);
      setIsOtherCategory(!!ticket.productCategory?.isOther);
      setIsOtherIssue(!!ticket.issueType?.isOther);
      setIsOtherJobType(!!ticket.jobType?.isOther);

      // Seed serial for initial warranty lookup
      if (ticket.serialNumber) setSerial(ticket.serialNumber);
    }
  }, [ticket, form]);
  // Handler for job type change (for Other Job Type field)
  const handleJobTypeChange = (_, opt) => {
    setIsOtherJobType(!!opt?.isOther);
    if (!opt?.isOther) form.setFieldValue("otherJobType", undefined);
  };

  // ── Auto-lookup warranty when debounced serial changes ───────────────────────
  useEffect(() => {
    const customerId = ticket?.customerId;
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
  }, [debouncedSerial, ticket?.customerId]);

  // ── Guard: loading / error ────────────────────────────────────────────────────
  if (isLoading) return <Spin fullscreen />;
  if (isError || !ticket) {
    return (
      <AppLayout>
        <Result
          status="404"
          title="Ticket not found"
          extra={
            <Button onClick={() => navigate("/super-admin/all-calls")}>
              Go back
            </Button>
          }
        />
      </AppLayout>
    );
  }

  if (ticket.status === "DONE") {
    return (
      <AppLayout>
        <PageShell title="Edit Ticket" backPath="/super-admin/all-calls">
          <Result
            status="warning"
            title="Ticket is closed"
            subTitle="Closed tickets cannot be edited."
            extra={
              <Button onClick={() => navigate(`/super-admin/all-calls/${id}`)}>
                View Ticket
              </Button>
            }
          />
        </PageShell>
      </AppLayout>
    );
  }

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleCategoryChange = (val, opt) => {
    setSelectedCategoryId(val);
    setIsOtherCategory(!!opt?.isOther);
    // Reset dependent fields when category changes
    form.setFieldsValue({
      issueTypeId: undefined,
      otherIssue: undefined,
      otherProduct: undefined,
    });
    setIsOtherIssue(false);
  };

  const handleIssueTypeChange = (_, opt) => {
    setIsOtherIssue(!!opt?.isOther);
    if (!opt?.isOther) form.setFieldValue("otherIssue", undefined);
  };

  // ── Submit ────────────────────────────────────────────────────────────────────
  const onFinish = async (values) => {
    try {
      // Remove empty / undefined / null values
      const cleaned = Object.fromEntries(
        Object.entries(values).filter(
          ([_, v]) => v !== undefined && v !== null && v !== "",
        ),
      );

      // Optional: handle "other" logic properly
      if (!isOtherIssue) delete cleaned.otherIssue;
      if (!isOtherCategory) delete cleaned.otherProduct;
      if (!isOtherJobType) delete cleaned.otherJobType;

      await updateTicket({
        id,
        ...cleaned,
      }).unwrap();

      notify("success", {
        message: "Ticket updated successfully",
        description: "Changes have been saved.",
      });

      navigate(`/super-admin/all-calls`);
    } catch (err) {
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <PageShell
        title={`Edit Ticket — ${ticket.ticketNo}`}
        subtitle="Update issue details, priority, or job type"
        backPath={`/super-admin/all-calls/${id}`}
      >
        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <div
            style={{
              background: "#fff",
              borderRadius: 14,
              border: "1px solid #e5e7eb",
              padding: 28,
            }}
          >
            <Row gutter={16}>
              {/* Priority */}
              <Col xs={24} md={12}>
                <Form.Item name="priority" label={<Text strong>Priority</Text>}>
                  <Select>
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

              {/* Job Type */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="jobTypeId"
                  label={<Text strong>Job Type</Text>}
                  rules={[{ required: true }]}
                >
                  <Select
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
                    label={<Text strong>Specify Job Type</Text>}
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input placeholder="Describe the job type..." />
                  </Form.Item>
                </Col>
              )}

              {/* Product Category — editable on edit */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="productCategoryId"
                  label={<Text strong>Product Category</Text>}
                  rules={[{ required: true, message: "Required" }]}
                >
                  <Select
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
                    label={<Text strong>Specify Product</Text>}
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input placeholder="What specific product?" />
                  </Form.Item>
                </Col>
              )}

              {/* Issue Type */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="issueTypeId"
                  label={<Text strong>Issue Type</Text>}
                >
                  <Select
                    allowClear
                    placeholder={
                      (selectedCategoryId ?? ticket?.productCategoryId)
                        ? "Select issue type"
                        : "Select category first"
                    }
                    options={issueTypeOptions}
                    disabled={!selectedCategoryId && !ticket?.productCategoryId}
                    onChange={handleIssueTypeChange}
                  />
                </Form.Item>
              </Col>

              {/* Other Issue — shown only when issueType isOther */}
              {isOtherIssue && (
                <Col xs={24} md={12}>
                  <Form.Item
                    name="otherIssue"
                    label={<Text strong>Specify Issue</Text>}
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input placeholder="Describe the issue…" />
                  </Form.Item>
                </Col>
              )}

              {/* Issue Brief */}
              <Col span={24}>
                <Form.Item
                  name="issueBrief"
                  label={<Text strong>Issue Summary</Text>}
                  rules={[{ required: true }, { min: 5 }, { max: 100 }]}
                >
                  <Input maxLength={100} showCount />
                </Form.Item>
              </Col>

              {/* Serial Number + inline warranty banner */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="serialNumber"
                  label={<Text strong>Serial Number</Text>}
                  tooltip="Warranty is re-checked automatically when you change the serial"
                >
                  <Input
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
                    placeholder="Optional"
                    value={serial}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSerial(val);
                      form.setFieldValue("serialNumber", val);
                      if (!val) setWarrantyResult(null);
                    }}
                    allowClear
                    onClear={() => {
                      setSerial("");
                      setWarrantyResult(null);
                    }}
                  />
                </Form.Item>

                <WarrantyBanner
                  data={warrantyResult !== "NOT_FOUND" ? warrantyResult : null}
                  isLoading={isLookingUp}
                  notFound={warrantyResult === "NOT_FOUND"}
                />
              </Col>

              {/* Service Location */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="serviceLocation"
                  label={<Text strong>Service Location</Text>}
                >
                  <Input placeholder="City / address" />
                </Form.Item>
              </Col>

              {/* Secondary Phone */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="secondaryPhone"
                  label={<Text strong>On-Site Phone</Text>}
                  rules={[
                    { pattern: /^[6-9]\d{9}$/, message: "Invalid number" },
                  ]}
                >
                  <Input placeholder="10-digit mobile" maxLength={10} />
                </Form.Item>
              </Col>

              {/* Description */}
              <Col span={24}>
                <Form.Item
                  name="description"
                  label={<Text strong>Description</Text>}
                  rules={[{ min: 10 }, { max: 1000 }]}
                >
                  <Input.TextArea
                    rows={4}
                    maxLength={500}
                    showCount
                    placeholder="Additional details…"
                  />
                </Form.Item>
              </Col>
            </Row>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 20,
                borderTop: "1px solid #f3f4f6",
                paddingTop: 20,
              }}
            >
              <Button onClick={() => navigate(`/super-admin/all-calls/${id}`)}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isSaving}
                icon={<SaveOutlined />}
                style={{ background: BRAND, borderColor: BRAND, minWidth: 140 }}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
