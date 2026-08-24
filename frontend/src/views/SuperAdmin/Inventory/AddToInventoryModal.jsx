import React, { useEffect } from "react";
import { Modal, Form, Switch, InputNumber, Typography } from "antd";

const { Text } = Typography;

export default function AddToInventoryModal({
  open,
  productName,
  loading,
  onCancel,
  onConfirm,
}) {
  const [form] = Form.useForm();
  const requireSerialNumbers = Form.useWatch("requireSerialNumbers", form);

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        requireSerialNumbers: true,
        reorderLevel: undefined,
      });
    }
  }, [open, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    await onConfirm({
      requireSerialNumbers: values.requireSerialNumbers !== false,
      reorderLevel: values.reorderLevel ?? null,
    });
  };

  return (
    <Modal
      title="Add to Inventory"
      open={open}
      onCancel={onCancel}
      onOk={handleOk}
      confirmLoading={loading}
      okText="Add to Inventory"
      destroyOnClose
    >
      <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        {productName
          ? `Track stock for ${productName}.`
          : "Track stock for this product."}{" "}
        You can add and remove units after this.
      </Text>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ requireSerialNumbers: true }}
      >
        <Form.Item
          name="requireSerialNumbers"
          label="Serial numbers"
          valuePropName="checked"
          style={{ marginBottom: 8 }}
        >
          <Switch checkedChildren="Required" unCheckedChildren="Not required" />
        </Form.Item>
        <Text
          type="secondary"
          style={{ display: "block", fontSize: 12, marginBottom: 16 }}
        >
          {requireSerialNumbers !== false
            ? "Each unit needs a serial when adding or removing stock."
            : "Stock is tracked by quantity only — no serial rows."}
        </Text>
        <Form.Item
          name="reorderLevel"
          label="Reorder level"
          extra="Low-stock warning threshold"
          style={{ marginBottom: 0 }}
        >
          <InputNumber
            min={0}
            step={1}
            style={{ width: "100%" }}
            placeholder="Optional"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
