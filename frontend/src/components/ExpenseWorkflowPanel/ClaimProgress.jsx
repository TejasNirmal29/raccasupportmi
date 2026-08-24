import React from "react";
import { Alert, Button, Descriptions, Flex, Steps, Tag, Typography } from "antd";
import { CheckCircleOutlined, DollarOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import {
  ExpenseStatusTag,
  assigneeDisplayName,
  normalizeExpenseStatus,
} from "@constants/expenseWorkflow";
import { SCard, expenseListPath, formatDateTime } from "./shared";
import { getWorkflowFlags, useExpenseActorFlags } from "./flags";

const { Text } = Typography;

export default function ClaimProgress({ expense, brand = "#1a3a70" }) {
  const navigate = useNavigate();
  const actor = useExpenseActorFlags();
  const flags = getWorkflowFlags(expense, actor);
  const listPath = expenseListPath(actor.isEmployee);
  const status = normalizeExpenseStatus(expense.status);
  const currentStep =
    status === "PAID" ||
    status === "CLOSED" ||
    status === "REJECTED" ||
    status === "CANCELLED"
      ? 3
      : status === "PENDING_PAYMENT"
        ? 2
        : status === "DRAFT"
          ? 0
          : 1;

  const paymentDescription =
    status === "PAID"
      ? "Paid"
      : status === "PENDING_PAYMENT"
        ? "Awaiting payment"
        : "After final approve";

  return (
    <>
      <SCard brand={brand} icon={<CheckCircleOutlined />} title="Claim progress">
        <Steps
          size="small"
          current={currentStep}
          status={
            status === "REJECTED"
              ? "error"
              : status === "CLOSED" || status === "CANCELLED"
                ? "wait"
                : undefined
          }
          items={[
            {
              title: status === "DRAFT" ? "Draft" : "Submitted",
              description: expense.expenseNo || "—",
            },
            {
              title: "Review chain",
              description: assigneeDisplayName(expense) || "Forward / review",
            },
            {
              title: "Payment",
              description: paymentDescription,
            },
            {
              title:
                status === "REJECTED"
                  ? "Rejected"
                  : status === "CLOSED"
                    ? "Closed"
                    : status === "PAID"
                      ? "Paid"
                      : "Done",
            },
          ]}
        />
        <Flex align="center" gap={8} style={{ marginTop: 10 }} wrap="wrap">
          <Text type="secondary" style={{ fontSize: 12 }}>
            Current status:
          </Text>
          <ExpenseStatusTag status={expense.status} />
          {assigneeDisplayName(expense) ? (
            <Tag style={{ borderRadius: 10 }}>
              With: {assigneeDisplayName(expense)}
            </Tag>
          ) : null}
        </Flex>
      </SCard>

      {status === "PENDING_PAYMENT" && (
        <Alert
          type={flags.showPayClose ? "success" : "info"}
          showIcon
          style={{ marginTop: 14 }}
          message={flags.showPayClose ? "Ready for payment" : "Awaiting payment"}
          description={
            flags.showPayClose
              ? `Use Pay / Close above to enter the bank tracking ID and mark this claim Paid${
                  expense.approvedAmount != null
                    ? ` (approved ₹${Number(expense.approvedAmount).toLocaleString("en-IN")})`
                    : ""
                }.`
              : assigneeDisplayName(expense)
                ? `Waiting for ${assigneeDisplayName(expense)} to record payment (System Admin can still Pay / Close or re-assign).`
                : "System Admin or Accounts will record payment."
          }
          action={
            <Button size="small" onClick={() => navigate(listPath)}>
              Back to expenses
            </Button>
          }
        />
      )}

      {status === "PAID" && (
        <>
          <Alert
            type="success"
            showIcon
            style={{ marginTop: 14 }}
            message="Payment completed"
            description={
              expense.paidByName
                ? `Paid by ${expense.paidByName}${
                    expense.paymentRef
                      ? ` · Tracking ID ${expense.paymentRef}`
                      : ""
                  }`
                : expense.paymentRef
                  ? `Tracking ID ${expense.paymentRef}`
                  : "This claim is marked Paid."
            }
            action={
              <Button size="small" onClick={() => navigate(listPath)}>
                Back to expenses
              </Button>
            }
          />
          <div style={{ marginTop: 14 }}>
            <SCard brand={brand} icon={<DollarOutlined />} title="Payment details">
              <Descriptions size="small" column={1}>
                <Descriptions.Item label="Transaction tracking ID">
                  {expense.paymentRef || "—"}
                </Descriptions.Item>
                {expense.approvedAmount != null ? (
                  <Descriptions.Item label="Approved amount">
                    {`₹${Number(expense.approvedAmount).toLocaleString("en-IN")}`}
                  </Descriptions.Item>
                ) : null}
                <Descriptions.Item label="Paid amount">
                  {expense.paidAmount != null
                    ? `₹${Number(expense.paidAmount).toLocaleString("en-IN")}`
                    : "—"}
                </Descriptions.Item>
                <Descriptions.Item label="Paid date">
                  {formatDateTime(expense.paidAt)}
                </Descriptions.Item>
                <Descriptions.Item label="Method">
                  {expense.paymentMethod || "—"}
                </Descriptions.Item>
                <Descriptions.Item label="Paid by">
                  {expense.paidByName || "—"}
                </Descriptions.Item>
                <Descriptions.Item label="Note">
                  {expense.paymentNote || "—"}
                </Descriptions.Item>
              </Descriptions>
            </SCard>
          </div>
        </>
      )}
    </>
  );
}
