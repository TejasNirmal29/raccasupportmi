// src/views/Technician/Expenses/ExpenseView.jsx
import React from "react";
import {
  Row,
  Col,
  Typography,
  Tag,
  Space,
  Flex,
  Avatar,
  Card,
  Alert,
  Button,
} from "antd";
import {
  UserOutlined,
  SolutionOutlined,
  FileProtectOutlined,
  DollarOutlined,
  CalendarOutlined,
  AuditOutlined,
  EditOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import PageActionBar from "@components/PageActionBar";
import { PageLoading, PageEmpty } from "@components/PageStates";
import { useGetExpenseQuery } from "@redux/api/expenseApi";
import ExpenseWorkflowPanel, {
  ExpenseWorkflowActions,
} from "@components/ExpenseWorkflowPanel";
import { ExpenseStatusTag, canEditExpense, normalizeExpenseStatus } from "@constants/expenseWorkflow";
import {
  EXPENSE_CATEGORY_MAP,
  formatExpenseDate,
  formatExpenseINR,
} from "@constants/expenseCategories";

const { Text, Paragraph } = Typography;
const BRAND = "#0f766e";

function KV({ label, value }) {
  return (
    <Flex
      justify="space-between"
      align="center"
      style={{ padding: "7px 0", borderBottom: "1px solid #f5f5f5" }}
    >
      <Text style={{ fontSize: 12, color: "#9ca3af" }}>{label}</Text>
      <Text
        strong
        style={{
          fontSize: 13,
          color: "#1f2937",
          maxWidth: 200,
          textAlign: "right",
        }}
      >
        {value ?? (
          <Text type="secondary" italic style={{ fontWeight: 400 }}>
            —
          </Text>
        )}
      </Text>
    </Flex>
  );
}

function SCard({ title, icon, children, extra, style }) {
  return (
    <Card
      size="small"
      bordered={false}
      style={{
        borderRadius: 14,
        boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
        ...style,
      }}
      title={
        <Flex align="center" gap={8}>
          <span style={{ color: BRAND, fontSize: 14 }}>{icon}</span>
          <Text style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>
            {title}
          </Text>
        </Flex>
      }
      extra={extra}
    >
      {children}
    </Card>
  );
}

export default function TechnicianExpenseView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useSelector((s) => s.auth?.user);

  const { data: expense, isLoading, isError } = useGetExpenseQuery(id, {
    refetchOnMountOrArgChange: true,
  });

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Expense"
          subtitle="Loading…"
          backPath="/technician/expenses"
        >
          <PageLoading tip="Loading expense…" />
        </PageShell>
      </AppLayout>
    );
  }
  if (isError || !expense) {
    return (
      <AppLayout>
        <PageShell
          title="Expense"
          subtitle="Not found"
          backPath="/technician/expenses"
        >
          <PageEmpty
            title="Expense not found"
            description="This expense could not be loaded."
            actionLabel="Back to list"
            onAction={() => navigate("/technician/expenses")}
          />
        </PageShell>
      </AppLayout>
    );
  }

  const catCfg = EXPENSE_CATEGORY_MAP[expense.category] ?? {
    label: expense.category,
    color: "default",
  };
  const status = normalizeExpenseStatus(expense.status);
  const isRejected = status === "REJECTED";
  const isApproved =
    status === "PENDING_PAYMENT" || status === "PAID";
  const showEdit = canEditExpense(expense, user);

  return (
    <AppLayout>
      <PageShell
        title={
          <Flex align="center" gap={12}>
            <span style={{ fontSize: 16, fontWeight: 700, color: BRAND }}>
              {expense.expenseNo || "Expense"}
            </span>
            <span style={{ fontSize: 18, fontWeight: 700, color: BRAND }}>
              {formatExpenseINR(expense.amount)}
            </span>
            <Tag
              color={catCfg.color}
              style={{ borderRadius: 20, fontWeight: 600, fontSize: 12 }}
            >
              {catCfg.label}
            </Tag>
          </Flex>
        }
        subtitle={
          <Flex align="center" gap={8} wrap="wrap" style={{ marginTop: 4 }}>
            <ExpenseStatusTag status={expense.status} />
            <Text type="secondary" style={{ fontSize: 12 }}>
              <CalendarOutlined style={{ marginRight: 4 }} />
              Spent on {formatExpenseDate(expense.spentAt)}
            </Text>
          </Flex>
        }
        backPath="/technician/expenses"
        extra={
          <PageActionBar>
            {showEdit && (
              <Button
                icon={<EditOutlined />}
                onClick={() =>
                  navigate(`/technician/expenses/${expense.id}/edit`)
                }
              >
                Edit
              </Button>
            )}
            <ExpenseWorkflowActions expense={expense} brand={BRAND} />
          </PageActionBar>
        }
      >
        {isRejected && expense.rejectionReason && (
          <Alert
            type="error"
            showIcon
            message="Expense Rejected"
            description={expense.rejectionReason}
            style={{ marginBottom: 16, borderRadius: 10 }}
          />
        )}

        <Row gutter={[16, 16]}>
          {/* ── LEFT ──────────────────────────────────────────────────── */}
          <Col xs={24} lg={16}>
            <Space direction="vertical" size={14} style={{ width: "100%" }}>
              {/* Expense Details */}
              <SCard icon={<DollarOutlined />} title="Expense Details">
                <div style={{ padding: "8px 0" }}>
                  <KV
                    label="Category"
                    value={
                      <Tag
                        color={catCfg.color}
                        style={{ borderRadius: 20, fontSize: 11, margin: 0 }}
                      >
                        {catCfg.label}
                      </Tag>
                    }
                  />
                  {/* Show otherCategory when category=OTHER */}
                  {expense.otherCategory && (
                    <KV
                      label="Specified Category"
                      value={expense.otherCategory}
                    />
                  )}
                  <KV
                    label="Amount"
                    value={
                      <Text strong style={{ color: BRAND, fontSize: 15 }}>
                        {formatExpenseINR(expense.amount)}
                      </Text>
                    }
                  />
                  {expense.approvedAmount != null && (
                    <KV
                      label="Approved amount"
                      value={
                        <Text strong style={{ color: "#16a34a", fontSize: 15 }}>
                          {formatExpenseINR(expense.approvedAmount)}
                        </Text>
                      }
                    />
                  )}
                  <KV label="Date Spent" value={formatExpenseDate(expense.spentAt)} />
                  <KV label="Submitted" value={formatExpenseDate(expense.createdAt)} />
                </div>
                {expense.description && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: "10px 14px",
                      background: "#f9fafb",
                      borderRadius: 8,
                      borderLeft: `3px solid ${BRAND}55`,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        color: "#9ca3af",
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                      }}
                    >
                      Description
                    </Text>
                    <Paragraph
                      style={{
                        margin: "4px 0 0",
                        color: "#374151",
                        fontSize: 13,
                      }}
                    >
                      {expense.description}
                    </Paragraph>
                  </div>
                )}
              </SCard>

              {/* Logistics details — only for LOGISTICS category */}
              {expense.category === "LOGISTICS" &&
                (expense.customerName || expense.poNumber) && (
                  <SCard
                    icon={<FileProtectOutlined />}
                    title="Logistics Details"
                  >
                    <div style={{ padding: "8px 0" }}>
                      <KV label="Customer Name" value={expense.customerName} />
                      <KV label="PO Number" value={expense.poNumber} />
                    </div>
                  </SCard>
                )}

              <ExpenseWorkflowPanel expense={expense} brand={BRAND} />
            </Space>
          </Col>

          {/* ── RIGHT SIDEBAR ─────────────────────────────────────────── */}
          <Col xs={24} lg={8}>
            <Space direction="vertical" size={14} style={{ width: "100%" }}>
              {/* Pre-Approval */}
              <SCard icon={<SolutionOutlined />} title="Pre-Approval">
                <div style={{ padding: "8px 0" }}>
                  <KV
                    label="Type"
                    value={
                      <Tag
                        color={
                          expense.approvalTakenFromType === "ADMIN"
                            ? "blue"
                            : "orange"
                        }
                        style={{ borderRadius: 20, fontSize: 11, margin: 0 }}
                      >
                        {expense.approvalTakenFromType}
                      </Tag>
                    }
                  />
                  {expense.approvalTakenFromType === "ADMIN" ? (
                    <KV
                      label="Admin Name"
                      value={expense.approvalTakenFrom?.name}
                    />
                  ) : (
                    <KV
                      label="Approver Name"
                      value={expense.approvalTakenFromName}
                    />
                  )}
                </div>
              </SCard>

              {/* System Review — only after a decision */}
              {(isApproved || isRejected) && (
                <SCard
                  icon={<AuditOutlined />}
                  title="System Review"
                  style={{
                    borderLeft: `3px solid ${isApproved ? "#16a34a" : "#dc2626"}`,
                  }}
                >
                  <div style={{ padding: "8px 0" }}>
                    <KV
                      label="Decision"
                      value={<ExpenseStatusTag status={expense.status} />}
                    />
                    <KV label="Reviewed By" value={expense.approvedByName} />
                    <KV
                      label="Reviewed On"
                      value={formatExpenseDate(expense.approvedAt)}
                    />
                    {isRejected && expense.rejectionReason && (
                      <KV label="Reason" value={expense.rejectionReason} />
                    )}
                  </div>
                </SCard>
              )}

              {/* Submitted By */}
              <SCard icon={<UserOutlined />} title="Submitted By">
                <Flex align="center" gap={12} style={{ margin: "10px 0 6px" }}>
                  <Avatar
                    size={40}
                    style={{
                      background: BRAND,
                      flexShrink: 0,
                      fontWeight: 700,
                    }}
                  >
                    {expense.submittedByActorName?.[0]?.toUpperCase()}
                  </Avatar>
                  <div>
                    <Text strong style={{ display: "block", fontSize: 14 }}>
                      {expense.submittedByActorName}
                    </Text>
                    <Tag
                      style={{ borderRadius: 20, fontSize: 10, marginTop: 2 }}
                    >
                      {expense.submittedByActorType === "TECHNICIAN"
                        ? "Technician"
                        : "Admin"}
                    </Tag>
                  </div>
                </Flex>
              </SCard>
            </Space>
          </Col>
        </Row>
      </PageShell>
    </AppLayout>
  );
}
