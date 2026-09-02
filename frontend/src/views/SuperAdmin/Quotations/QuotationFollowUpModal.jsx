import React, { useEffect } from "react";
import { Modal, Form, DatePicker, Select, Input, Radio, Space, Typography } from "antd";
import dayjs from "dayjs";

import {
  QUOTATION_CLOSE_REASON_OPTIONS,
  toQuotationDatePayload,
} from "./quotationUtils";

const { Text } = Typography;

export default function QuotationFollowUpModal({
  open,
  onCancel,
  quotation,
  onReschedule,
  onClose,
  rescheduling = false,
  closing = false,
}) {
  const [form] = Form.useForm();
  const action = Form.useWatch("action", form);
  const closeReason = Form.useWatch("closeReason", form);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      action: "reschedule",
      nextFollowUpAt: quotation?.nextFollowUpAt
        ? dayjs(quotation.nextFollowUpAt)
        : dayjs().add(2, "day"),
      closeReason: "REQUIREMENT_CLOSED",
      closeReasonNote: "",
    });
  }, [open, quotation, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    if (values.action === "reschedule") {
      await onReschedule({
        nextFollowUpAt: toQuotationDatePayload(values.nextFollowUpAt),
      });
      return;
    }
    await onClose({
      closeReason: values.closeReason,
      closeReasonNote: values.closeReasonNote?.trim() || null,
    });
  };

  return (
    <Modal
      title={`Follow up — ${quotation?.quoteNo ?? "Quote"}`}
      open={open}
      onCancel={onCancel}
      onOk={handleOk}
      okText={action === "close" ? "Close quote" : "Save follow-up date"}
      confirmLoading={rescheduling || closing}
      destroyOnClose
    >
      <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        Reschedule the next follow-up or close this quote with a reason.
      </Text>
      <Form form={form} layout="vertical" initialValues={{ action: "reschedule" }}>
        <Form.Item name="action" label="Action">
          <Radio.Group>
            <Space direction="vertical">
              <Radio value="reschedule">Set new follow-up date</Radio>
              <Radio value="close">Close quote</Radio>
            </Space>
          </Radio.Group>
        </Form.Item>

        {action === "reschedule" ? (
          <Form.Item
            name="nextFollowUpAt"
            label="Next follow-up"
            rules={[{ required: true, message: "Pick a follow-up date" }]}
          >
            <DatePicker
              style={{ width: "100%" }}
              format="DD/MM/YYYY"
              disabledDate={(current) =>
                Boolean(current && current.startOf("day").isBefore(dayjs().startOf("day")))
              }
            />
          </Form.Item>
        ) : (
          <>
            <Form.Item
              name="closeReason"
              label="Close reason"
              rules={[{ required: true, message: "Select a reason" }]}
            >
              <Select options={QUOTATION_CLOSE_REASON_OPTIONS} />
            </Form.Item>
            <Form.Item
              name="closeReasonNote"
              label="Notes"
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (getFieldValue("closeReason") !== "OTHER") {
                      return Promise.resolve();
                    }
                    if (value?.trim()) return Promise.resolve();
                    return Promise.reject(new Error("Please add a note for Other"));
                  },
                }),
              ]}
            >
              <Input.TextArea
                rows={3}
                placeholder={
                  closeReason === "OTHER"
                    ? "Required when reason is Other"
                    : "Optional details"
                }
              />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}
