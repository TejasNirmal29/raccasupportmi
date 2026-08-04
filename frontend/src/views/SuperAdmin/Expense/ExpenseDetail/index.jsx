// Matches TicketView pattern. Approve/Reject gated by EXPENSES approve grant.

import React, { useState } from "react";
import {
  Row, Col, Typography, Tag, Space, Button, Flex,
  Avatar, Card, Result, Alert, Modal, Form, Input,
} from "antd";
import {
  ArrowLeftOutlined, UserOutlined,
  CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined,
  FileImageOutlined, SolutionOutlined, FileProtectOutlined,
  DollarOutlined, CalendarOutlined, AuditOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import PageActionBar from "@components/PageActionBar";
import { PageLoading } from "@components/PageStates";
import GstDownloadButton from "@components/GstDownloadButton";
import { useGetExpenseQuery, useApproveExpenseMutation } from "@redux/api/expenseApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Text, Paragraph } = Typography;
const { TextArea }         = Input;
const BRAND                = "#1a3a70";

const CATEGORY_MAP = {
  LOGISTICS:  { label: "Logistics",         color: "geekblue" },
  STATIONARY: { label: "Office Stationary", color: "purple"   },
  TRAVEL:     { label: "Travel",            color: "cyan"     },
  FOOD:       { label: "Food / Meals",      color: "orange"   },
  STAY:       { label: "Stay",              color: "gold"     },
  OTHER:      { label: "Other",             color: "default"  },
};

const STATUS_CONFIG = {
  PENDING:  { color: "orange", label: "Pending",  icon: <ClockCircleOutlined />  },
  APPROVED: { color: "green",  label: "Approved", icon: <CheckCircleOutlined />  },
  REJECTED: { color: "red",    label: "Rejected", icon: <CloseCircleOutlined />  },
};

// ── Shared UI pieces (mirrors TicketView) ─────────────────────────────────────
function KV({ label, value }) {
  return (
    <Flex
      justify="space-between"
      align="center"
      style={{ padding: "7px 0", borderBottom: "1px solid #f5f5f5" }}
    >
      <Text style={{ fontSize: 12, color: "#9ca3af" }}>{label}</Text>
      <Text strong style={{ fontSize: 13, color: "#1f2937", maxWidth: 220, textAlign: "right" }}>
        {value ?? <Text type="secondary" italic style={{ fontWeight: 400 }}>—</Text>}
      </Text>
    </Flex>
  );
}

function SCard({ title, icon, children, extra, style }) {
  return (
    <Card
      size="small"
      bordered={false}
      style={{ borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.06)", ...style }}
      title={
        <Flex align="center" gap={8}>
          <span style={{ color: BRAND, fontSize: 14 }}>{icon}</span>
          <Text style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>{title}</Text>
        </Flex>
      }
      extra={extra}
    >
      {children}
    </Card>
  );
}

function formatINR(amount) {
  return `₹${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
}

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function AdminExpenseDetail() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const notify   = useNotifier();
  const { can } = useModulePermission();
  const canApproveExpense = can(MODULE.EXPENSES, "approve");

  const [rejectOpen, setRejectOpen] = useState(false);
  const [form]                       = Form.useForm();

  const { data: expense, isLoading, isError } = useGetExpenseQuery(id);
  const [approveExpense, { isLoading: isActing }]    = useApproveExpenseMutation();

  if (isLoading) {
    return (
      <AppLayout>
        <PageLoading tip="Loading expense…" />
      </AppLayout>
    );
  }
  if (isError || !expense) {
    return (
      <AppLayout>
        <Result
          status="404"
          title="Expense Not Found"
          extra={<Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>Go Back</Button>}
        />
      </AppLayout>
    );
  }

  const catCfg    = CATEGORY_MAP[expense.category]  ?? { label: expense.category, color: "default" };
  const statusCfg = STATUS_CONFIG[expense.status]   ?? STATUS_CONFIG.PENDING;
  const isRejected = expense.status === "REJECTED";
  const isApproved = expense.status === "APPROVED";
  const isPending  = expense.status === "PENDING";

  const receiptFiles = Array.isArray(expense.receiptUrl)
    ? expense.receiptUrl
    : expense.receiptUrl ? [expense.receiptUrl] : [];

  const onApprove = async () => {
    try {
      await approveExpense({ id: expense.id, status: "APPROVED" }).unwrap();
      notify("success", { message: "Expense Approved" });
    } catch (err) {
      notify("error", { message: "Approval Failed", description: Helpers.errorHandler(err) });
    }
  };

  const onReject = async () => {
    try {
      const { reason } = await form.validateFields();
      await approveExpense({ id: expense.id, status: "REJECTED", rejectionReason: reason }).unwrap();
      notify("success", { message: "Expense Rejected" });
      setRejectOpen(false);
      form.resetFields();
    } catch (err) {
      if (err?.errorFields) return;   // Ant Design validation error — stay open
      notify("error", { message: "Rejection Failed", description: Helpers.errorHandler(err) });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title={
          <Flex align="center" gap={12}>
            <span style={{ fontSize: 18, fontWeight: 700, color: BRAND }}>
              {formatINR(expense.amount)}
            </span>
            <Tag color={catCfg.color} style={{ borderRadius: 20, fontWeight: 600, fontSize: 12 }}>
              {catCfg.label}
            </Tag>
          </Flex>
        }
        subtitle={
          <Flex align="center" gap={8} wrap="wrap" style={{ marginTop: 4 }}>
            <Tag color={statusCfg.color} icon={statusCfg.icon} style={{ borderRadius: 20, fontWeight: 600, fontSize: 12 }}>
              {statusCfg.label}
            </Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>
              <CalendarOutlined style={{ marginRight: 4 }} />
              Spent on {formatDate(expense.spentAt)}
            </Text>
          </Flex>
        }
        backPath="/super-admin/expenses"
        extra={
          isPending && canApproveExpense ? (
            <PageActionBar>
              <Button
                danger
                icon={<CloseCircleOutlined />}
                onClick={() => setRejectOpen(true)}
              >
                Reject
              </Button>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                loading={isActing}
                style={{ background: "#16a34a", borderColor: "#16a34a" }}
                onClick={onApprove}
              >
                Approve
              </Button>
            </PageActionBar>
          ) : null
        }
      >
        {/* Rejection banner */}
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

          {/* ── LEFT ────────────────────────────────────────────────────── */}
          <Col xs={24} lg={16}>
            <Space direction="vertical" size={14} style={{ width: "100%" }}>

              {/* Expense Details */}
              <SCard icon={<DollarOutlined />} title="Expense Details">
                <div style={{ padding: "8px 0" }}>
                  <KV
                    label="Category"
                    value={
                      <Tag color={catCfg.color} style={{ borderRadius: 20, fontSize: 11, margin: 0 }}>
                        {catCfg.label}
                      </Tag>
                    }
                  />
                  {expense.otherCategory && (
                    <KV label="Specified Category" value={expense.otherCategory} />
                  )}
                  <KV
                    label="Amount"
                    value={<Text strong style={{ color: BRAND, fontSize: 15 }}>{formatINR(expense.amount)}</Text>}
                  />
                  <KV label="Date Spent" value={formatDate(expense.spentAt)} />
                  <KV label="Submitted"  value={formatDate(expense.createdAt)} />
                </div>
                {expense.description && (
                  <div style={{ marginTop: 12, padding: "10px 14px", background: "#f9fafb", borderRadius: 8, borderLeft: `3px solid ${BRAND}55` }}>
                    <Text style={{ fontSize: 11, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Description
                    </Text>
                    <Paragraph style={{ margin: "4px 0 0", color: "#374151", fontSize: 13 }}>
                      {expense.description}
                    </Paragraph>
                  </div>
                )}
              </SCard>

              {/* Logistics details */}
              {expense.category === "LOGISTICS" && (expense.customerName || expense.poNumber) && (
                <SCard icon={<FileProtectOutlined />} title="Logistics Details">
                  <div style={{ padding: "8px 0" }}>
                    <KV label="Customer Name" value={expense.customerName} />
                    <KV label="PO Number"     value={expense.poNumber} />
                  </div>
                </SCard>
              )}

              {/* Receipts */}
              <SCard icon={<FileImageOutlined />} title={`Receipts (${receiptFiles.length})`}>
                {receiptFiles.length > 0 ? (
                  <Flex gap={10} wrap="wrap" style={{ paddingTop: 8 }}>
                    {receiptFiles.map((url, i) => (
                      <GstDownloadButton key={i} storedPath={url} type="expense" notify={notify} />
                    ))}
                  </Flex>
                ) : (
                  <Text type="secondary" style={{ fontSize: 12 }}>No receipt uploaded.</Text>
                )}
              </SCard>

            </Space>
          </Col>

          {/* ── RIGHT SIDEBAR ────────────────────────────────────────────── */}
          <Col xs={24} lg={8}>
            <Space direction="vertical" size={14} style={{ width: "100%" }}>

              {/* Pre-Approval */}
              <SCard icon={<SolutionOutlined />} title="Pre-Approval">
                <div style={{ padding: "8px 0" }}>
                  <KV
                    label="Type"
                    value={
                      <Tag
                        color={expense.approvalTakenFromType === "ADMIN" ? "blue" : "orange"}
                        style={{ borderRadius: 20, fontSize: 11, margin: 0 }}
                      >
                        {expense.approvalTakenFromType}
                      </Tag>
                    }
                  />
                  {expense.approvalTakenFromType === "ADMIN" ? (
                    <KV label="Admin Name"    value={expense.approvalTakenFrom?.name}   />
                  ) : (
                    <KV label="Approver Name" value={expense.approvalTakenFromName}     />
                  )}
                </div>
              </SCard>

              {/* System Review */}
              {(isApproved || isRejected) && (
                <SCard
                  icon={<AuditOutlined />}
                  title="System Review"
                  style={{ borderLeft: `3px solid ${isApproved ? "#16a34a" : "#dc2626"}` }}
                >
                  <div style={{ padding: "8px 0" }}>
                    <KV
                      label="Decision"
                      value={
                        <Tag color={statusCfg.color} icon={statusCfg.icon} style={{ borderRadius: 20, fontSize: 11, margin: 0 }}>
                          {statusCfg.label}
                        </Tag>
                      }
                    />
                    <KV label="Reviewed By" value={expense.approvedByName} />
                    <KV label="Reviewed On" value={formatDate(expense.approvedAt)} />
                    {isRejected && expense.rejectionReason && (
                      <KV label="Reason" value={expense.rejectionReason} />
                    )}
                  </div>
                </SCard>
              )}

              {/* Submitted By */}
              <SCard icon={<UserOutlined />} title="Submitted By">
                <Flex align="center" gap={12} style={{ margin: "10px 0 6px" }}>
                  <Avatar size={40} style={{ background: BRAND, flexShrink: 0, fontWeight: 700 }}>
                    {expense.submittedByActorName?.[0]?.toUpperCase()}
                  </Avatar>
                  <div>
                    <Text strong style={{ display: "block", fontSize: 14 }}>
                      {expense.submittedByActorName}
                    </Text>
                    <Tag style={{ borderRadius: 20, fontSize: 10, marginTop: 2 }}>
                      {expense.submittedByActorType === "TECHNICIAN" ? "Technician" : "Admin"}
                    </Tag>
                  </div>
                </Flex>
              </SCard>

            </Space>
          </Col>
        </Row>

        {/* Reject modal */}
        <Modal
          open={rejectOpen}
          title="Reject Expense"
          okText="Reject"
          okButtonProps={{ danger: true, loading: isActing }}
          onOk={onReject}
          onCancel={() => { setRejectOpen(false); form.resetFields(); }}
          destroyOnClose
        >
          <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
            <Form.Item
              name="reason"
              label="Rejection Reason"
              rules={[
                { required: true, message: "Please provide a reason"          },
                { min: 5,         message: "At least 5 characters"            },
                { max: 500,       message: "Max 500 characters"               },
              ]}
            >
              <TextArea rows={4} maxLength={500} showCount placeholder="Why is this expense being rejected?" />
            </Form.Item>
          </Form>
        </Modal>

      </PageShell>
    </AppLayout>
  );
}