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

import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  DatePicker,
  Flex,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Upload,
} from "antd";
import {
  FileProtectOutlined,
  InboxOutlined,
  SolutionOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import {
  useGetApprovalAdminOptionsQuery,
  useLazySearchExpenseAssigneesQuery,
} from "@redux/api/expenseApi";
import BranchCreateBanner from "@components/BranchCreateBanner";
import {
  decodeAssigneeValue,
  encodeAssigneeValue,
  normalizeExpenseStatus,
} from "@constants/expenseWorkflow";
import GstDownloadButton from "@components/GstDownloadButton";
import { useNotifier } from "@components/NotificationProvider";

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
 * Builds FormData that matches CreateExpenseDto (create) or UpdateExpenseDto (edit).
 */
export function buildExpenseFormData(
  values,
  hasSystemApprovers,
  branchId,
  options = {},
) {
  const formData = new FormData();
  if (!options.isEdit) {
    appendIfPresent(formData, "branchId", branchId);
  }
  const selectedApprover = values.approvalTakenFromSelection;
  const hasAtf = Boolean(selectedApprover);
  const approvalTakenFromType = !hasAtf
    ? "OTHER"
    : !hasSystemApprovers || selectedApprover === OTHER_APPROVER_VALUE
      ? "OTHER"
      : "ADMIN";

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

  if (values.category === "OTHER") {
    appendIfPresent(formData, "otherCategory", values.otherCategory);
  }
  if (values.category === "LOGISTICS") {
    appendIfPresent(formData, "customerName", values.customerName);
    appendIfPresent(formData, "poNumber", values.poNumber);
  }

  formData.append("approvalTakenFromType", approvalTakenFromType);
  if (approvalTakenFromType === "ADMIN") {
    appendIfPresent(formData, "approvalTakenFromId", selectedApprover);
  } else {
    appendIfPresent(
      formData,
      "approvalTakenFromName",
      values.approvalTakenFromName || "Not specified",
    );
  }

  const assignee = decodeAssigneeValue(values.assigneeSelection);
  if (assignee) {
    formData.append("assigneeType", assignee.assigneeType);
    formData.append("assigneeId", assignee.assigneeId);
  }

  const receipts = Array.isArray(values.receipts) ? values.receipts : [];
  receipts.forEach((file) => {
    const blob = file?.originFileObj ?? file;
    if (blob) formData.append("receipts", blob);
  });

  if (options.asDraft) {
    formData.append("asDraft", "true");
  }

  return formData;
}

export function expenseToFormValues(expense) {
  if (!expense) return {};
  const isAdminAtf = expense.approvalTakenFromType === "ADMIN";
  return {
    category: expense.category,
    otherCategory: expense.otherCategory || undefined,
    amount: Number(expense.amount),
    spentAt: expense.spentAt ? dayjs(expense.spentAt) : undefined,
    description: expense.description || undefined,
    customerName: expense.customerName || undefined,
    poNumber: expense.poNumber || undefined,
    approvalTakenFromSelection: isAdminAtf
      ? expense.approvalTakenFromId
      : expense.approvalTakenFromName
        ? OTHER_APPROVER_VALUE
        : undefined,
    approvalTakenFromName:
      !isAdminAtf && expense.approvalTakenFromName
        ? expense.approvalTakenFromName
        : undefined,
    assigneeSelection: expense.assigneeUserId
      ? encodeAssigneeValue("USER", expense.assigneeUserId)
      : expense.assigneeTechId
        ? encodeAssigneeValue("TECHNICIAN", expense.assigneeTechId)
        : undefined,
  };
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
  form: externalForm,
  allowDraft = false,
  cancelPath,
  isEdit = false,
  initialExpense = null,
}) {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [internalForm] = Form.useForm();
  const form = externalForm ?? internalForm;

  const selectedCategory = Form.useWatch("category", form);
  const approvalSelection = Form.useWatch("approvalTakenFromSelection", form);

  const { data: approvalAdminData, isLoading: loadingAdmins } =
    useGetApprovalAdminOptionsQuery();
  const [searchAssignees, { data: assigneeSearchData, isFetching: searchingAssignees }] =
    useLazySearchExpenseAssigneesQuery();
  const [assigneeOptions, setAssigneeOptions] = useState([]);

  const approvalAdmins = useMemo(
    () => getOptionsPayload(approvalAdminData),
    [approvalAdminData],
  );
  const hasSystemApprovers = approvalAdmins.length > 0;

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

  useEffect(() => {
    if (approvalSelection !== OTHER_APPROVER_VALUE) {
      form.setFieldsValue({ approvalTakenFromName: undefined });
    }
  }, [approvalSelection, form]);

  useEffect(() => {
    if (!initialExpense) return;
    form.setFieldsValue(expenseToFormValues(initialExpense));

    const currentValue = expenseToFormValues(initialExpense).assigneeSelection;
    const currentLabel =
      initialExpense.assigneeUser?.name ||
      initialExpense.assigneeTech?.fullName;
    if (currentValue && currentLabel) {
      setAssigneeOptions([{ value: currentValue, label: currentLabel }]);
    }
  }, [initialExpense, form]);

  useEffect(() => {
    searchAssignees({ limit: 20 })
      .unwrap()
      .then((res) => {
        const rows = getOptionsPayload(res);
        setAssigneeOptions((prev) => {
          const mapped = rows.map((row) => ({
            value: encodeAssigneeValue(row.type, row.id),
            label: row.label || row.name,
          }));
          const missing = prev.filter(
            (p) => !mapped.some((m) => m.value === p.value),
          );
          return [...missing, ...mapped];
        });
      })
      .catch(() => {});
  }, [searchAssignees]);

  const handleAssigneeSearch = (q) => {
    searchAssignees({ q: q || undefined, limit: 20 })
      .unwrap()
      .then((res) => {
        const rows = getOptionsPayload(res);
        setAssigneeOptions((prev) => {
          const mapped = rows.map((row) => ({
            value: encodeAssigneeValue(row.type, row.id),
            label: row.label || row.name,
          }));
          const missing = prev.filter(
            (p) => !mapped.some((m) => m.value === p.value),
          );
          return [...missing, ...mapped];
        });
      })
      .catch(() => {});
  };

  const editStatus = normalizeExpenseStatus(initialExpense?.status);
  const assigneeRequired =
    !isEdit || editStatus === "PENDING_ASSIGNEE";
  const isOtherApproval =
    !approvalSelection ||
    !hasSystemApprovers ||
    approvalSelection === OTHER_APPROVER_VALUE;
  const isLogistics = selectedCategory === "LOGISTICS";
  const isOtherCategory = selectedCategory === "OTHER";
  const existingReceipts = initialExpense?.receiptUrl ?? [];

  const handleFinish = (values) => {
    onSubmit(
      buildExpenseFormData(values, hasSystemApprovers, branchId, {
        isEdit,
      }),
      { asDraft: false, isEdit },
    );
  };

  const handleSaveDraft = async () => {
    try {
      const values = await form.validateFields([
        "category",
        "amount",
        "spentAt",
        "description",
        "otherCategory",
        "customerName",
        "poNumber",
        "receipts",
        "approvalTakenFromSelection",
        "approvalTakenFromName",
      ]);
      onSubmit(
        buildExpenseFormData(values, hasSystemApprovers, branchId, {
          asDraft: true,
          isEdit,
        }),
        { asDraft: true, isEdit },
      );
    } catch {
      /* validation errors stay on the form */
    }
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
                  {!isEdit && <span style={{ color: "red" }}>*</span>}
                  {isEdit ? "Add receipts (optional)" : "Receipt Upload"}
                </Space>
              }
              bordered={false}
              style={{ borderRadius: 12 }}
            >
              {isEdit && existingReceipts.length > 0 && (
                <Flex gap={8} wrap="wrap" style={{ marginBottom: 12 }}>
                  {existingReceipts.map((url) => (
                    <GstDownloadButton
                      key={url}
                      storedPath={url}
                      type="expense"
                      notify={notify}
                    />
                  ))}
                </Flex>
              )}
              <Form.Item
                name="receipts"
                valuePropName="fileList"
                getValueFromEvent={normalizeUpload}
                extra={
                  isEdit
                    ? "Existing receipts are kept. Upload only new files to add."
                    : "JPG, PNG, or WEBP · up to 10 files"
                }
                rules={
                  isEdit
                    ? []
                    : [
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
                      ]
                }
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
            <Card
              title={<Space>Route claim</Space>}
              bordered={false}
              style={{ borderRadius: 12 }}
            >
              <Form.Item
                name="assigneeSelection"
                label="First person to review"
                rules={
                  assigneeRequired
                    ? [
                        {
                          required: true,
                          message: "Search and select the first reviewer",
                        },
                      ]
                    : undefined
                }
                extra={
                  isEdit
                    ? editStatus === "DRAFT"
                      ? "Optional on draft — required when you submit."
                      : "Changing this reassigns the claim for review."
                    : "Required to submit. Search any Technician or Admin."
                }
              >
                <Select
                  showSearch
                  filterOption={false}
                  onSearch={handleAssigneeSearch}
                  loading={searchingAssignees}
                  options={assigneeOptions}
                  placeholder="Search name or email…"
                  notFoundContent={
                    searchingAssignees
                      ? "Searching…"
                      : getOptionsPayload(assigneeSearchData).length === 0
                        ? "No matches"
                        : null
                  }
                />
              </Form.Item>
            </Card>

            <Card
              title={<Space>Pre-Approval (optional)</Space>}
              bordered={false}
              style={{ borderRadius: 12 }}
            >
              <Form.Item
                name="approvalTakenFromSelection"
                label="Approval Taken From"
                extra={
                  isEdit
                    ? "Optional offline label"
                    : "Offline label only — routing uses the person above."
                }
              >
                <Select
                  allowClear
                  loading={loadingAdmins}
                  options={approvalOptions}
                  placeholder="Optional offline approver"
                  optionRender={(opt) => <Space>{opt.label}</Space>}
                />
              </Form.Item>

              {isOtherApproval && approvalSelection === OTHER_APPROVER_VALUE && (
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

            {!isEdit && (
            <Card
              bordered={false}
              style={{
                borderRadius: 12,
                background: "#f9fafb",
                border: "1px solid #e5e7eb",
              }}
            >
              <SectionLabel>What happens next</SectionLabel>
              <Flex
                align="center"
                gap={8}
                wrap="wrap"
                style={{ marginBottom: 10 }}
              >
                {[
                  { n: "1", label: "You submit" },
                  { n: "2", label: "Assignee accepts / forwards" },
                  { n: "3", label: "System Admin final → pay" },
                ].map((step, i, arr) => (
                  <React.Fragment key={step.n}>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#111827",
                      }}
                    >
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          background: primaryColor,
                          color: "#fff",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 11,
                        }}
                      >
                        {step.n}
                      </span>
                      {step.label}
                    </span>
                    {i < arr.length - 1 && (
                      <span style={{ color: "#9ca3af", fontSize: 14 }}>→</span>
                    )}
                  </React.Fragment>
                ))}
              </Flex>
              <p
                style={{
                  fontSize: 13,
                  color: "#6b7280",
                  margin: 0,
                  lineHeight: 1.6,
                }}
              >
                Search the{" "}
                <strong style={{ color: "#111827" }}>first person</strong> who
                should review this claim. They can Accept, Forward, or Reject.
                A{" "}
                <strong style={{ color: "#111827" }}>System Admin</strong>{" "}
                final-approves to Pending payment; Accounts or System Admin
                pay-closes with a transaction tracking ID.
              </p>
            </Card>
            )}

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
            {allowDraft && !isEdit && (
              <Button
                block
                size="large"
                loading={loading}
                style={{ borderRadius: 8, marginTop: -8 }}
                onClick={handleSaveDraft}
              >
                Save as draft
              </Button>
            )}
            <Button
              block
              size="large"
              style={{ borderRadius: 8, marginTop: -8 }}
              onClick={() =>
                cancelPath ? navigate(cancelPath) : navigate(-1)
              }
            >
              Cancel
            </Button>
          </div>
        </Col>
      </Row>
    </Form>
  );
}
