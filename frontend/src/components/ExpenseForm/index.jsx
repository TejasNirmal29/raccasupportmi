// src/components/ExpenseForm.jsx
//
// Shared form for AdminCreateExpense + TechnicianCreateExpense.
// All 6 backend categories are shown — role-filtering is handled by the
// parent page if ever needed, but the backend enforces the real rules.
//
// Approval dropdown (single select):
//   ADMIN entries → sends approvalTakenFromId + type=ADMIN
//   "Other"       → shows text field, sends approvalTakenFromName + type=OTHER
//   No admins     → auto-selects OTHER, dropdown shows only "Other / Manual Entry"

import React, { useEffect, useMemo } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Tag,
  Upload,
} from "antd";
import {
  FileProtectOutlined,
  InboxOutlined,
  SolutionOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useGetApprovalAdminOptionsQuery } from "@redux/api/expenseApi";
import BranchCreateBanner from "@components/BranchCreateBanner";

const { TextArea } = Input;

// ── Constants ─────────────────────────────────────────────────────────────────
const OTHER_APPROVER_VALUE = "__OTHER__";

// Matches backend EXPENSE_CATEGORIES enum exactly (dto.mts)
const EXPENSE_CATEGORIES = [
  { label: "Logistics", value: "LOGISTICS" },
  { label: "Office Stationary", value: "STATIONARY" },
  { label: "Travel", value: "TRAVEL" },
  { label: "Food / Meals", value: "FOOD" },
  { label: "Stay / Accommodation", value: "STAY" },
  { label: "Other", value: "OTHER" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function normalizeUpload(event) {
  if (Array.isArray(event)) return event;
  return event?.fileList ?? [];
}

function getOptionsPayload(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function appendIfPresent(formData, key, value) {
  if (value === undefined || value === null || value === "") return;
  formData.append(key, value);
}

/**
 * Builds FormData that exactly matches the backend CreateExpenseDto.
 * Exported so tests can call it independently.
 *
 * Rules enforced here (mirrors Zod superRefine):
 *  - category=OTHER   → otherCategory sent; rejected for other categories
 *  - category=LOGISTICS → customerName + poNumber sent; rejected for other categories
 *  - type=ADMIN → approvalTakenFromId sent, name omitted
 *  - type=OTHER → approvalTakenFromName sent, id omitted
 */
export function buildExpenseFormData(values, hasLevel1Admins, branchId) {
  const formData = new FormData();
  appendIfPresent(formData, "branchId", branchId);
  const selectedApprover = values.approvalTakenFromSelection;
  const approvalTakenFromType =
    !hasLevel1Admins || selectedApprover === OTHER_APPROVER_VALUE
      ? "OTHER"
      : "ADMIN";

  // Core fields
  appendIfPresent(formData, "category", values.category);
  appendIfPresent(formData, "amount", String(values.amount));
  appendIfPresent(
    formData,
    "spentAt",
    values.spentAt?.format
      ? values.spentAt.format("YYYY-MM-DD")
      : values.spentAt,
  );
  appendIfPresent(formData, "description", values.description);

  // Category-specific fields — only send what the backend expects
  if (values.category === "OTHER") {
    appendIfPresent(formData, "otherCategory", values.otherCategory);
  }
  if (values.category === "LOGISTICS") {
    appendIfPresent(formData, "customerName", values.customerName);
    appendIfPresent(formData, "poNumber", values.poNumber);
  }

  // Pre-approval — mutually exclusive fields
  formData.append("approvalTakenFromType", approvalTakenFromType);
  if (approvalTakenFromType === "ADMIN") {
    appendIfPresent(formData, "approvalTakenFromId", selectedApprover);
    // approvalTakenFromName must NOT be sent for ADMIN type
  } else {
    appendIfPresent(
      formData,
      "approvalTakenFromName",
      values.approvalTakenFromName,
    );
    // approvalTakenFromId must NOT be sent for OTHER type
  }

  // Receipts — multipart array
  const receipts = Array.isArray(values.receipts) ? values.receipts : [];
  receipts.forEach((file) => {
    const blob = file?.originFileObj ?? file;
    if (blob) formData.append("receipts", blob);
  });

  return formData;
}

// ── Tiny shared UI pieces ─────────────────────────────────────────────────────
const SectionLabel = ({ children }) => (
  <p
    style={{
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "#9ca3af",
      margin: "0 0 16px 0",
    }}
  >
    {children}
  </p>
);

// ── Main component ────────────────────────────────────────────────────────────
export default function ExpenseForm({
  onSubmit,
  loading = false,
  primaryColor = "#1f4b99",
  submitLabel = "Submit Expense",
  branchId,
}) {
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const selectedCategory = Form.useWatch("category", form);
  const approvalSelection = Form.useWatch("approvalTakenFromSelection", form);

  // ── Level 1 admins for the approval dropdown ──────────────────────────────
  const { data: approvalAdminData, isLoading: loadingAdmins } =
    useGetApprovalAdminOptionsQuery();

  const approvalAdmins = useMemo(
    () => getOptionsPayload(approvalAdminData),
    [approvalAdminData],
  );
  const hasLevel1Admins = approvalAdmins.length > 0;

  // Single dropdown — all admins + "Other / Manual Entry" always at the bottom
  const approvalOptions = useMemo(
    () => [
      ...approvalAdmins.map((admin) => ({
        label: admin.name,
        value: admin.id,
        isAdmin: true,
      })),
      {
        label: "Other",
        value: OTHER_APPROVER_VALUE,
        isAdmin: false,
      },
    ],
    [approvalAdmins],
  );

  // Clear manual-name whenever an admin is selected
  useEffect(() => {
    if (approvalSelection !== OTHER_APPROVER_VALUE) {
      form.setFieldsValue({ approvalTakenFromName: undefined });
    }
  }, [approvalSelection, form]);

  // Derived booleans
  const isOtherApproval =
    !hasLevel1Admins || approvalSelection === OTHER_APPROVER_VALUE;
  const isLogistics = selectedCategory === "LOGISTICS";
  const isOtherCategory = selectedCategory === "OTHER";

  const handleFinish = (values) => {
    onSubmit(buildExpenseFormData(values, hasLevel1Admins, branchId));
  };

  return (
    <Form form={form} layout="vertical" onFinish={handleFinish} size="large">
      <BranchCreateBanner />
      <Row gutter={[24, 24]}>
        {/* ── LEFT: main content ─────────────────────────────────────────── */}
        <Col xs={24} lg={16}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Expense Details ──────────────────────────────────────────── */}
            <Card
              title={<Space>Expense Details</Space>}
              bordered={false}
              style={{ borderRadius: 12 }}
            >
              <Row gutter={16}>
                {/* Category */}
                <Col xs={24} md={8}>
                  <Form.Item
                    name="category"
                    label="Category"
                    rules={[{ required: true, message: "Select a category" }]}
                  >
                    <Select
                      placeholder="Select category"
                      options={EXPENSE_CATEGORIES}
                      onChange={() =>
                        // Clear all category-specific fields on change
                        form.setFieldsValue({
                          customerName: undefined,
                          poNumber: undefined,
                          otherCategory: undefined,
                        })
                      }
                    />
                  </Form.Item>
                </Col>

                {/* LOGISTICS fields — inline after category, same row ───── */}
                {isLogistics && (
                  <>
                    <Col xs={24} md={8}>
                      <Form.Item
                        name="customerName"
                        label="Customer Name"
                        rules={[
                          { required: true, message: "Required for Logistics" },
                        ]}
                      >
                        <Input
                          prefix={<UserOutlined style={{ color: "#9ca3af" }} />}
                          placeholder="e.g. SchoolSure"
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item
                        name="poNumber"
                        label="PO Number"
                        rules={[
                          { required: true, message: "Required for Logistics" },
                        ]}
                      >
                        <Input
                          prefix={
                            <FileProtectOutlined style={{ color: "#9ca3af" }} />
                          }
                          placeholder="e.g. PO-9921"
                        />
                      </Form.Item>
                    </Col>
                  </>
                )}

                {/* OTHER category — specify text ──────────────────────── */}
                {isOtherCategory && (
                  <Col xs={24} md={16}>
                    <Form.Item
                      name="otherCategory"
                      label="Specify Category"
                      rules={[
                        {
                          required: true,
                          message: "Please describe the category",
                        },
                        { min: 2, message: "At least 2 characters" },
                        { max: 100, message: "Max 100 characters" },
                      ]}
                    >
                      <Input
                        placeholder="e.g. Equipment rental, Miscellaneous repair…"
                        maxLength={100}
                        showCount
                      />
                    </Form.Item>
                  </Col>
                )}

                {/* Amount */}
                <Col xs={24} md={8}>
                  <Form.Item
                    name="amount"
                    label="Amount (INR)"
                    rules={[
                      { required: true, message: "Enter an amount" },
                      {
                        type: "number",
                        min: 0.01,
                        message: "Must be greater than 0",
                      },
                      {
                        type: "number",
                        max: 9_999_999.99,
                        message: "Must be less than ₹1,00,00,000",
                      },
                    ]}
                  >
                    <InputNumber
                      style={{ width: "100%" }}
                      prefix="₹"
                      min={0.01}
                      max={9_999_999.99}
                      step={0.01}
                      precision={2}
                      placeholder="0.00"
                    />
                  </Form.Item>
                </Col>

                {/* Date */}
                <Col xs={24} md={8}>
                  <Form.Item
                    name="spentAt"
                    label="Date of Expense"
                    rules={[{ required: true, message: "Select a date" }]}
                  >
                    <DatePicker style={{ width: "100%" }} />
                  </Form.Item>
                </Col>

                {/* Description — optional, min 2 if provided (matches DTO) */}
                <Col span={24}>
                  <Form.Item
                    name="description"
                    label="Description / Remarks"
                    rules={[
                      { min: 2, message: "At least 2 characters if provided" },
                      {
                        max: 1000,
                        message: "Keep remarks under 1000 characters",
                      },
                    ]}
                  >
                    <TextArea
                      rows={3}
                      placeholder="Briefly explain what the expense was for…"
                      showCount
                      maxLength={1000}
                    />
                  </Form.Item>
                </Col>
              </Row>
            </Card>

            {/* Receipt Upload ───────────────────────────────────────────── */}
            <Card
              title={
                <Space>
                  <span style={{ color: "red" }}>*</span> Receipt Upload
                </Space>
              }
              bordered={false}
              style={{ borderRadius: 12 }}
            >
              <Form.Item
                name="receipts"
                valuePropName="fileList"
                getValueFromEvent={normalizeUpload}
                extra="JPG, PNG, or WEBP · up to 10 files"
                rules={[
                  {
                    required: true,
                    message: "At least one receipt is required",
                  },
                  {
                    validator: async (_, fileList) => {
                      if (Array.isArray(fileList) && fileList.length > 0)
                        return;
                      throw new Error("Upload at least one receipt");
                    },
                  },
                ]}
              >
                <Upload.Dragger
                  beforeUpload={() => false}
                  accept=".jpg,.jpeg,.png,.webp"
                  multiple
                  maxCount={10}
                  listType="picture"
                >
                  <p className="ant-upload-drag-icon">
                    <InboxOutlined style={{ color: primaryColor }} />
                  </p>
                  <p
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      margin: "8px 0 4px",
                    }}
                  >
                    Click or drag receipts here
                  </p>
                  <p style={{ fontSize: 12, color: "#9ca3af", margin: 0 }}>
                    Multiple files allowed · max 10
                  </p>
                </Upload.Dragger>
              </Form.Item>
            </Card>
          </div>
        </Col>

        {/* ── RIGHT: sidebar ─────────────────────────────────────────────── */}
        <Col xs={24} lg={8}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Pre-Approval ────────────────────────────────────────────── */}
            <Card
              title={<Space> Pre-Approval</Space>}
              bordered={false}
              style={{ borderRadius: 12 }}
            >
              {/* Warn only when there are truly no Level 1 admins */}
              {!hasLevel1Admins && !loadingAdmins && (
                <Alert
                  type="warning"
                  showIcon
                  message="No Level 1 Admin available"
                  description="Manual approver entry is required."
                  style={{ marginBottom: 16, fontSize: 12 }}
                />
              )}

              {/*
                Single dropdown — all Level 1 admins + "Other / Manual Entry".
                When no admins exist: only "Other / Manual Entry" is shown (not disabled),
                so the user sees their selection clearly and the field validates correctly.
              */}
              <Form.Item
                name="approvalTakenFromSelection"
                label="Approval Taken From"
                rules={[{ required: true, message: "Choose an approver" }]}
                extra={
                  isOtherApproval
                    ? "Will be sent as type: OTHER"
                    : "Will be sent as type: ADMIN"
                }
              >
                <Select
                  loading={loadingAdmins}
                  options={approvalOptions}
                  placeholder="Select an approver"
                  optionRender={(opt) => <Space>{opt.label}</Space>}
                />
              </Form.Item>

              {/* Manual name — only when OTHER selected or no admins */}
              {isOtherApproval && (
                <Form.Item
                  name="approvalTakenFromName"
                  label="Approver Name"
                  rules={[
                    { required: true, message: "Enter approver name" },
                    { min: 2, message: "At least 2 characters" },
                    { max: 200, message: "Max 200 characters" },
                  ]}
                >
                  <Input
                    prefix={<SolutionOutlined style={{ color: "#9ca3af" }} />}
                    placeholder="Site Manager / Verbal approval / External person"
                  />
                </Form.Item>
              )}
            </Card>

            {/* What happens next ───────────────────────────────────────── */}
            <Card
              bordered={false}
              style={{
                borderRadius: 12,
                background: "#f9fafb",
                border: "1px solid #e5e7eb",
              }}
            >
              <SectionLabel>What happens next</SectionLabel>
              <p
                style={{
                  fontSize: 13,
                  color: "#6b7280",
                  margin: 0,
                  lineHeight: 1.6,
                }}
              >
                Expense is submitted as{" "}
                <strong style={{ color: "#111827" }}>PENDING</strong> and
                reviewed by admin. Track status from your expense list.
              </p>
            </Card>

            {/* Submit + Cancel ─────────────────────────────────────────── */}
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              size="large"
              style={{
                background: primaryColor,
                borderColor: primaryColor,
                height: 46,
                borderRadius: 8,
                fontWeight: 600,
                fontSize: 15,
              }}
            >
              {submitLabel}
            </Button>
            <Button
              block
              size="large"
              style={{ borderRadius: 8, marginTop: -8 }}
              onClick={() => navigate(-1)}
            >
              Cancel
            </Button>
          </div>
        </Col>
      </Row>
    </Form>
  );
}
