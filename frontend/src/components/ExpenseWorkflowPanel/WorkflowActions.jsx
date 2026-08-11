import React, { useState } from "react";
import {
  Alert,
  Button,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Typography,
} from "antd";
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DollarOutlined,
  SendOutlined,
  ShareAltOutlined,
  StopOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  EXPENSE_PAYMENT_METHODS,
  decodeAssigneeValue,
} from "@constants/expenseWorkflow";
import {
  useAcceptExpenseMutation,
  useAssignPaymentExpenseMutation,
  useCancelCloseExpenseMutation,
  useCancelExpenseMutation,
  useFinalApproveExpenseMutation,
  useForwardExpenseMutation,
  usePaymentCloseExpenseMutation,
  useRejectReviewExpenseMutation,
  useSendExpenseToSaMutation,
  useSubmitExpenseMutation,
} from "@redux/api/expenseApi";
import AssigneeSelect from "./AssigneeSelect";
import { expenseListPath } from "./shared";
import { getWorkflowFlags, useExpenseActorFlags } from "./flags";

const { Paragraph } = Typography;
const { TextArea } = Input;

export default function WorkflowActions({ expense, brand = "#1a3a70" }) {
  const notify = useNotifier();
  const navigate = useNavigate();
  const actor = useExpenseActorFlags();
  const flags = getWorkflowFlags(expense, actor);
  const listPath = expenseListPath(actor.isEmployee);

  const [acceptExpense, { isLoading: accepting }] = useAcceptExpenseMutation();
  const [forwardExpense, { isLoading: forwarding }] =
    useForwardExpenseMutation();
  const [rejectReview, { isLoading: rejecting }] =
    useRejectReviewExpenseMutation();
  const [finalApprove, { isLoading: finalizing }] =
    useFinalApproveExpenseMutation();
  const [paymentClose, { isLoading: paying }] =
    usePaymentCloseExpenseMutation();
  const [assignPayment, { isLoading: assigningPayment }] =
    useAssignPaymentExpenseMutation();
  const [sendToSa, { isLoading: sending }] = useSendExpenseToSaMutation();
  const [cancelClose, { isLoading: closing }] =
    useCancelCloseExpenseMutation();
  const [submitExpense, { isLoading: submitting }] =
    useSubmitExpenseMutation();
  const [cancelExpense, { isLoading: cancelling }] =
    useCancelExpenseMutation();
  const [modal, setModal] = useState(null);
  const [result, setResult] = useState(null);
  const [form] = Form.useForm();
  const paymentRoute = Form.useWatch("paymentRoute", form);
  const acting =
    accepting ||
    forwarding ||
    rejecting ||
    finalizing ||
    paying ||
    assigningPayment ||
    sending ||
    closing;

  const openPayClose = () => {
    form.setFieldsValue({
      paidAt: dayjs(),
      paidAmount: Number(expense.amount),
      paymentMethod: "BANK_TRANSFER",
    });
    setModal("payClose");
  };

  const openFinalApprove = () => {
    form.resetFields();
    form.setFieldsValue({ paymentRoute: "ASSIGN" });
    setModal("finalApprove");
  };

  const openAssignPayment = () => {
    form.resetFields();
    setModal("assignPayment");
  };

  const onConfirmModal = async () => {
    const values = await form.validateFields();
    try {
      if (modal === "accept") {
        await acceptExpense({ id: expense.id, note: values.note }).unwrap();
        notify("success", { message: "Claim accepted" });
        setModal(null);
        form.resetFields();
      } else if (modal === "forward") {
        const assignee = decodeAssigneeValue(values.assigneeSelection);
        await forwardExpense({
          id: expense.id,
          ...assignee,
          note: values.note,
        }).unwrap();
        notify("success", { message: "Expense forwarded" });
        setModal(null);
        form.resetFields();
      } else if (modal === "reject") {
        await rejectReview({
          id: expense.id,
          rejectionReason: values.note,
        }).unwrap();
        notify("success", { message: "Expense rejected" });
        setModal(null);
        form.resetFields();
        setResult({
          kind: "reject",
          title: "Expense rejected",
          description: "The submitter has been notified.",
        });
      } else if (modal === "finalApprove") {
        const route = values.paymentRoute;
        const assignee = decodeAssigneeValue(values.assigneeSelection);
        if (route === "ASSIGN" && !assignee) {
          notify("error", { message: "Select a person to send for payment" });
          return;
        }
        await finalApprove({
          id: expense.id,
          note: values.note,
          paymentRoute: route,
          ...(assignee || {}),
        }).unwrap();
        setModal(null);
        form.resetFields();
        if (route === "SELF") {
          setResult({
            kind: "finalApproveSelf",
            title: assignee
              ? "Final approved — you or assignee can pay"
              : "Final approved",
            description: assignee
              ? "The selected person can Pay / Close. You can also Pay / Close yourself, or assign someone else."
              : "You can Pay / Close now, or assign someone else for payment.",
            canPayNow: true,
            canAssignPayment: true,
          });
        } else {
          setResult({
            kind: "finalApprove",
            title: "Sent for payment",
            description:
              "The selected person has been notified. They can Pay / Close with the bank tracking ID. You can still Pay / Close yourself if needed.",
            canPayNow: actor.canPayClose,
            canAssignPayment: actor.isSa,
          });
        }
      } else if (modal === "assignPayment") {
        const assignee = decodeAssigneeValue(values.assigneeSelection);
        await assignPayment({
          id: expense.id,
          ...assignee,
          note: values.note,
        }).unwrap();
        setModal(null);
        form.resetFields();
        setResult({
          kind: "assignPayment",
          title: "Assigned for payment",
          description:
            "The selected person has been notified and can Pay / Close. You can still Pay / Close yourself.",
          canPayNow: actor.canPayClose,
        });
      } else if (modal === "payClose") {
        await paymentClose({
          id: expense.id,
          paymentRef: values.paymentRef,
          paidAt: values.paidAt?.toISOString?.() ?? values.paidAt,
          paidAmount: values.paidAmount,
          paymentMethod: values.paymentMethod,
          paymentNote: values.paymentNote,
        }).unwrap();
        setModal(null);
        form.resetFields();
        setResult({
          kind: "payClose",
          title: "Payment closed",
          description: `Tracking ID: ${values.paymentRef}. The claim is marked Paid.`,
        });
      } else if (modal === "sendToSa") {
        await sendToSa({ id: expense.id, note: values.note }).unwrap();
        notify("success", { message: "Sent to System Admin" });
        setModal(null);
        form.resetFields();
      } else if (modal === "cancelClose") {
        await cancelClose({
          id: expense.id,
          closeReason: values.note,
        }).unwrap();
        setModal(null);
        form.resetFields();
        setResult({
          kind: "cancelClose",
          title: "Expense closed",
          description: "This claim is closed and retained for records.",
        });
      } else if (modal === "submitDraft") {
        const assignee = decodeAssigneeValue(values.assigneeSelection);
        await submitExpense({
          id: expense.id,
          ...assignee,
          note: values.note,
        }).unwrap();
        notify("success", { message: "Expense submitted" });
        setModal(null);
        form.resetFields();
      }
    } catch (err) {
      notify("error", {
        message: "Action failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (!expense) return null;

  const modalTitle = {
    accept: "Accept claim",
    forward: "Forward",
    reject: "Reject",
    finalApprove: "Final approve",
    payClose: "Pay / Close",
    assignPayment: "Assign for payment",
    sendToSa: "Send to System Admin",
    cancelClose: "Cancel / Close",
    submitDraft: "Submit draft",
  }[modal];

  return (
    <>
      <Space wrap>
        {flags.showDraftActions && (
          <>
            <Button
              loading={cancelling}
              onClick={async () => {
                try {
                  await cancelExpense(expense.id).unwrap();
                  notify("success", { message: "Draft cancelled" });
                  navigate(listPath);
                } catch (err) {
                  notify("error", {
                    message: "Cancel failed",
                    description: Helpers.errorHandler(err),
                  });
                }
              }}
            >
              Cancel draft
            </Button>
            <Button
              type="primary"
              style={{ background: brand, borderColor: brand }}
              onClick={() => setModal("submitDraft")}
            >
              Submit
            </Button>
          </>
        )}

        {flags.showAssigneeActions && (
          <>
            <Button
              icon={<CheckCircleOutlined />}
              onClick={() => setModal("accept")}
            >
              Accept
            </Button>
            <Button
              type="primary"
              icon={<ShareAltOutlined />}
              style={{ background: brand, borderColor: brand }}
              onClick={() => setModal("forward")}
            >
              Forward
            </Button>
            <Button
              danger
              icon={<CloseCircleOutlined />}
              onClick={() => setModal("reject")}
            >
              Reject
            </Button>
          </>
        )}

        {flags.showFinalApprove && (
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            style={{ background: "#16a34a", borderColor: "#16a34a" }}
            onClick={openFinalApprove}
          >
            Final approve
          </Button>
        )}

        {flags.showPayClose && (
          <Button
            type="primary"
            icon={<DollarOutlined />}
            style={{ background: brand, borderColor: brand }}
            onClick={openPayClose}
          >
            Pay / Close
          </Button>
        )}

        {flags.showAssignPayment && (
          <Button icon={<ShareAltOutlined />} onClick={openAssignPayment}>
            Assign for payment
          </Button>
        )}

        {flags.showSendToSa && (
          <Button icon={<SendOutlined />} onClick={() => setModal("sendToSa")}>
            Send to System Admin
          </Button>
        )}

        {flags.showCancelClose && (
          <Button
            danger
            icon={<StopOutlined />}
            onClick={() => setModal("cancelClose")}
          >
            Cancel / Close
          </Button>
        )}
      </Space>

      <Modal
        open={!!modal}
        title={modalTitle}
        okText={
          modal === "reject" || modal === "cancelClose"
            ? "Confirm"
            : modal === "payClose"
              ? "Pay & close"
              : modal === "finalApprove"
                ? paymentRoute === "SELF"
                  ? "Approve"
                  : "Approve & send for payment"
                : modal === "assignPayment"
                  ? "Assign"
                  : "Confirm"
        }
        okButtonProps={{
          danger: modal === "reject" || modal === "cancelClose",
          loading: acting || submitting,
        }}
        onOk={onConfirmModal}
        onCancel={() => {
          setModal(null);
          form.resetFields();
        }}
        destroyOnClose
        width={
          modal === "payClose" ||
          modal === "finalApprove" ||
          modal === "assignPayment"
            ? 520
            : 480
        }
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          {(modal === "forward" ||
            modal === "submitDraft" ||
            modal === "assignPayment") && (
            <Form.Item
              name="assigneeSelection"
              label={
                modal === "forward"
                  ? "Forward to"
                  : modal === "assignPayment"
                    ? "Assign payment to"
                    : "First person"
              }
              rules={[{ required: true, message: "Select a person" }]}
            >
              <AssigneeSelect
                usersOnly={modal === "assignPayment"}
                placeholder={
                  modal === "assignPayment"
                    ? "Search admin name or email…"
                    : undefined
                }
              />
            </Form.Item>
          )}

          {modal === "finalApprove" && (
            <>
              <Form.Item
                name="paymentRoute"
                label="After approval"
                rules={[
                  { required: true, message: "Choose what happens next" },
                ]}
              >
                <Radio.Group
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                  onChange={() => {
                    form.setFieldsValue({ assigneeSelection: undefined });
                  }}
                >
                  <Radio value="ASSIGN">
                    Send to another person for payment
                    <div
                      style={{ fontSize: 12, color: "#6b7280", marginLeft: 24 }}
                    >
                      Search and select who should Pay / Close this claim
                    </div>
                  </Radio>
                  <Radio value="SELF">
                    I will pay / close (and can still assign someone)
                    <div
                      style={{ fontSize: 12, color: "#6b7280", marginLeft: 24 }}
                    >
                      Approve now, then pay yourself and/or assign another person
                    </div>
                  </Radio>
                </Radio.Group>
              </Form.Item>
              {(paymentRoute === "ASSIGN" || paymentRoute === "SELF") && (
                <Form.Item
                  name="assigneeSelection"
                  label={
                    paymentRoute === "SELF"
                      ? "Also assign for payment (optional)"
                      : "Send payment to"
                  }
                  rules={
                    paymentRoute === "ASSIGN"
                      ? [{ required: true, message: "Select a person" }]
                      : []
                  }
                >
                  <AssigneeSelect
                    allowClear={paymentRoute === "SELF"}
                    usersOnly
                    placeholder="Search admin name or email…"
                  />
                </Form.Item>
              )}
            </>
          )}

          {modal === "payClose" ? (
            <>
              <Form.Item
                name="paymentRef"
                label="Transaction tracking ID"
                rules={[
                  { required: true, message: "Required" },
                  { min: 2, message: "At least 2 characters" },
                ]}
              >
                <Input placeholder="UTR / UPI ref / cheque no" maxLength={120} />
              </Form.Item>
              <Form.Item
                name="paidAt"
                label="Paid date"
                rules={[{ required: true, message: "Required" }]}
              >
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item
                name="paidAmount"
                label="Paid amount"
                rules={[{ required: true, message: "Required" }]}
              >
                <InputNumber min={0.01} style={{ width: "100%" }} prefix="₹" />
              </Form.Item>
              <Form.Item
                name="paymentMethod"
                label="Payment method"
                rules={[{ required: true, message: "Required" }]}
              >
                <Select options={EXPENSE_PAYMENT_METHODS} />
              </Form.Item>
              <Form.Item name="paymentNote" label="Bank / payer note">
                <TextArea rows={2} maxLength={500} showCount />
              </Form.Item>
            </>
          ) : (
            <Form.Item
              name="note"
              label={
                modal === "reject" || modal === "cancelClose"
                  ? "Reason"
                  : "Note (optional)"
              }
              rules={
                modal === "reject" || modal === "cancelClose"
                  ? [
                      { required: true, message: "Reason is required" },
                      { min: 5, message: "At least 5 characters" },
                      { max: 500, message: "Max 500 characters" },
                    ]
                  : [{ max: 500, message: "Max 500 characters" }]
              }
            >
              <TextArea rows={3} maxLength={500} showCount />
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Modal
        open={!!result}
        title={result?.title}
        onCancel={() => setResult(null)}
        footer={
          <Space wrap>
            <Button onClick={() => setResult(null)}>Stay on this claim</Button>
            {result?.canAssignPayment && (
              <Button
                icon={<ShareAltOutlined />}
                onClick={() => {
                  setResult(null);
                  openAssignPayment();
                }}
              >
                Assign for payment
              </Button>
            )}
            {result?.canPayNow && (
              <Button
                type="primary"
                icon={<DollarOutlined />}
                style={{ background: brand, borderColor: brand }}
                onClick={() => {
                  setResult(null);
                  openPayClose();
                }}
              >
                Pay / Close myself
              </Button>
            )}
            <Button
              type={result?.canPayNow || result?.canAssignPayment ? "default" : "primary"}
              icon={<ArrowLeftOutlined />}
              style={
                result?.canPayNow || result?.canAssignPayment
                  ? undefined
                  : { background: brand, borderColor: brand, color: "#fff" }
              }
              onClick={() => {
                setResult(null);
                navigate(listPath);
              }}
            >
              Back to expenses
            </Button>
          </Space>
        }
        destroyOnClose
      >
        <Paragraph style={{ marginBottom: 0 }}>{result?.description}</Paragraph>
        {(result?.kind === "finalApprove" ||
          result?.kind === "finalApproveSelf") && (
          <Alert
            type="info"
            showIcon
            style={{ marginTop: 12 }}
            message="Either path works"
            description="Pay yourself now, or assign another person for payment while the claim is Pending payment."
          />
        )}
      </Modal>
    </>
  );
}
