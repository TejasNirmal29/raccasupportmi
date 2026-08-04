// src/views/SuperAdmin/Inventory/RegisterSaleModal.jsx
import React from "react";
import { Modal, Form, Select, DatePicker, InputNumber, Input, Alert } from "antd";
import dayjs from "dayjs";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import { useRegisterInventorySaleMutation } from "@redux/api/inventoryApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";

const { TextArea } = Input;

export default function RegisterSaleModal({ itemId, serials, open, onClose }) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [registerSale, { isLoading }] = useRegisterInventorySaleMutation();
  const { createBranchId, branches, selectedBranch } = useBranch();

  const availableSerials = (serials ?? []).filter(
    (s) =>
      s.status === "IN_STOCK" &&
      (!createBranchId || s.branchId === createBranchId),
  );
  const branchLabel =
    selectedBranch?.name ||
    branches.find((b) => b.id === createBranchId)?.name ||
    null;

  const handleOk = async () => {
    if (!createBranchId) {
      notify("error", {
        message: "Select a branch",
        description: "Pick a concrete branch in the header before registering a sale.",
      });
      return;
    }
    try {
      const values = await form.validateFields();
      await registerSale({
        id: itemId,
        serialIds: values.serialIds,
        customerId: values.customerId,
        branchId: createBranchId,
        soldAt: values.soldAt.format("YYYY-MM-DD"),
        warrantyMonths: values.warrantyMonths,
        warrantyNotes: values.warrantyNotes || undefined,
      }).unwrap();
      notify("success", { message: "Sale registered and warranty started" });
      form.resetFields();
      onClose();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Failed to register sale",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Modal
      open={open}
      title="Register Sale"
      okText="Register Sale"
      okButtonProps={{ loading: isLoading, disabled: !createBranchId }}
      onOk={handleOk}
      onCancel={() => {
        form.resetFields();
        onClose();
      }}
      destroyOnClose
      width={560}
    >
      {!createBranchId ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Select a branch in the header before registering a sale."
        />
      ) : (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={`Sale will be recorded against ${branchLabel || "the selected branch"}.`}
        />
      )}
      <Form
        form={form}
        layout="vertical"
        style={{ marginTop: 8 }}
        initialValues={{ soldAt: dayjs(), warrantyMonths: 12 }}
      >
        <Form.Item
          name="serialIds"
          label="Serial Numbers"
          rules={[{ required: true, message: "Select at least one serial" }]}
        >
          <Select
            mode="multiple"
            placeholder="Select serial numbers to sell"
            options={availableSerials.map((s) => ({
              value: s.id,
              label: s.serialNumber,
            }))}
            notFoundContent="No serials in stock for this branch"
          />
        </Form.Item>
        <Form.Item
          name="customerId"
          label="Customer"
          rules={[{ required: true, message: "Select a customer" }]}
        >
          <CustomerSearchSelect
            size="middle"
            branchId={createBranchId || undefined}
          />
        </Form.Item>
        <Form.Item
          name="soldAt"
          label="Sold On"
          rules={[{ required: true, message: "Select sale date" }]}
        >
          <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
        </Form.Item>
        <Form.Item
          name="warrantyMonths"
          label="Warranty (months)"
          rules={[{ required: true, message: "Enter warranty months" }]}
        >
          <InputNumber min={1} max={120} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="warrantyNotes" label="Warranty Notes (optional)">
          <TextArea rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
