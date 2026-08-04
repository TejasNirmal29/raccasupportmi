// src/views/SuperAdmin/Inventory/StockAdjustModal.jsx
import React, { useEffect, useMemo } from "react";
import {
  Modal,
  Form,
  InputNumber,
  Input,
  Select,
  Typography,
  Alert,
  Flex,
  Tag,
  Space,
  Spin,
} from "antd";
import {
  PlusCircleOutlined,
  MinusCircleOutlined,
  ArrowRightOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import { useBranch } from "@contexts/BranchContext";
import { useGetInventoryItemQuery } from "@redux/api/inventoryApi";
import { stockStatus } from "./inventoryUtils";

const { Text, Title } = Typography;
const { TextArea } = Input;

function BranchQtyPreview({ label, qty, status, accent }) {
  return (
    <Flex
      vertical
      align="center"
      style={{
        flex: 1,
        minWidth: 110,
        padding: "12px 14px",
        borderRadius: 10,
        background: accent || "#f8fafc",
        border: "1px solid #e2e8f0",
      }}
    >
      <Text type="secondary" style={{ fontSize: 12, marginBottom: 4 }}>
        {label}
      </Text>
      <Text strong style={{ fontSize: 26, lineHeight: 1.1 }}>
        {qty}
      </Text>
      {status ? (
        <Tag color={status.color} style={{ marginTop: 8, marginInlineEnd: 0 }}>
          {status.label}
        </Tag>
      ) : null}
    </Flex>
  );
}

export default function StockAdjustModal({
  mode, // "add" | "subtract" | null
  open,
  form,
  loading,
  onCancel,
  onSubmit,
  itemId,
  itemName,
  itemUnit,
  reorderLevel,
  /** Fallback qty when we don't yet know the selected branch stock */
  fallbackQty = 0,
}) {
  const { branches, createBranchId, selectedBranchId, canViewAll } = useBranch();
  const isAdd = mode === "add";
  const watchedBranchId = Form.useWatch("branchId", form);
  const watchedQty = Form.useWatch("quantity", form);

  const selectedId = watchedBranchId || createBranchId || undefined;
  const needsExplicitBranch =
    canViewAll && !selectedBranchId && branches.length > 1;

  const { data: stockRes, isFetching: stockLoading } = useGetInventoryItemQuery(
    { id: itemId, branchId: selectedId },
    { skip: !open || !itemId || !selectedId },
  );

  const branchQty =
    stockRes?.data?.branchQuantity != null
      ? Number(stockRes.data.branchQuantity)
      : selectedId
        ? fallbackQty
        : 0;

  const branchMeta = useMemo(
    () => branches.find((b) => b.id === selectedId) ?? null,
    [branches, selectedId],
  );

  const qtyNum = Number(watchedQty) || 0;
  const afterQty = isAdd
    ? branchQty + qtyNum
    : Math.max(0, branchQty - qtyNum);
  const beforeStatus = stockStatus(branchQty, reorderLevel);
  const afterStatus = stockStatus(afterQty, reorderLevel);
  const overSubtract = !isAdd && qtyNum > branchQty;

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: b.code ? `${b.name} (${b.code})` : b.name,
      })),
    [branches],
  );

  useEffect(() => {
    if (!open) return;
    const next = selectedBranchId || createBranchId || branches[0]?.id;
    if (next && !form.getFieldValue("branchId")) {
      form.setFieldsValue({ branchId: next });
    }
  }, [open, selectedBranchId, createBranchId, branches, form]);

  return (
    <Modal
      open={open}
      title={
        <Space>
          {isAdd ? (
            <PlusCircleOutlined style={{ color: "#16a34a" }} />
          ) : (
            <MinusCircleOutlined style={{ color: "#dc2626" }} />
          )}
          <span>{isAdd ? "Add stock" : "Subtract stock"}</span>
        </Space>
      }
      okText={isAdd ? "Add to branch" : "Subtract from branch"}
      okButtonProps={{
        loading,
        disabled: overSubtract || !selectedId,
        style: isAdd
          ? { background: "#16a34a", borderColor: "#16a34a" }
          : { background: "#dc2626", borderColor: "#dc2626" },
      }}
      onOk={onSubmit}
      onCancel={onCancel}
      destroyOnClose
      width={520}
    >
      {itemName ? (
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          Item: <Text strong>{itemName}</Text>
          {itemUnit ? ` · ${itemUnit}` : ""}
        </Text>
      ) : null}

      {needsExplicitBranch ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message="You are viewing all branches"
          description="Choose which branch this stock change applies to. Stock is never shared across branches."
        />
      ) : null}

      <Form form={form} layout="vertical" style={{ marginTop: 4 }}>
        <Form.Item
          name="branchId"
          label={
            <Space size={6}>
              <EnvironmentOutlined />
              <span>{isAdd ? "Add stock to branch" : "Subtract stock from branch"}</span>
            </Space>
          }
          rules={[{ required: true, message: "Select which branch" }]}
          extra={
            branchMeta
              ? `Stock will ${isAdd ? "go into" : "come from"} ${branchMeta.name}${
                  branchMeta.code ? ` (${branchMeta.code})` : ""
                }.`
              : "Pick the destination branch before confirming."
          }
        >
          <Select
            size="large"
            showSearch
            optionFilterProp="label"
            placeholder="Select branch"
            options={branchOptions}
          />
        </Form.Item>

        <div
          style={{
            marginBottom: 16,
            padding: 14,
            borderRadius: 12,
            border: `1px solid ${isAdd ? "#bbf7d0" : "#fecaca"}`,
            background: isAdd ? "#f0fdf4" : "#fef2f2",
          }}
        >
          <Flex align="center" justify="space-between" gap={8} wrap="wrap">
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Destination
              </Text>
              <Title level={5} style={{ margin: "2px 0 0" }}>
                {branchMeta?.name || "Select a branch"}
              </Title>
              {branchMeta?.code ? (
                <Tag style={{ marginTop: 4 }}>{branchMeta.code}</Tag>
              ) : null}
            </div>
            {stockLoading ? (
              <Spin size="small" />
            ) : (
              <Flex align="center" gap={10} style={{ flex: 1, justifyContent: "flex-end" }}>
                <BranchQtyPreview
                  label="Now"
                  qty={branchQty}
                  status={beforeStatus}
                />
                <ArrowRightOutlined style={{ color: "#64748b" }} />
                <BranchQtyPreview
                  label="After"
                  qty={afterQty}
                  status={afterStatus}
                  accent={isAdd ? "#dcfce7" : "#fee2e2"}
                />
              </Flex>
            )}
          </Flex>
        </div>

        <Form.Item
          name="quantity"
          label="Quantity"
          rules={[
            { required: true, message: "Enter a quantity" },
            { type: "number", min: 0.01, message: "Must be greater than 0" },
          ]}
        >
          <InputNumber
            min={0.01}
            step={1}
            size="large"
            style={{ width: "100%" }}
            addonAfter={itemUnit || "units"}
          />
        </Form.Item>

        {overSubtract ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 14 }}
            message={`Only ${branchQty} available at ${branchMeta?.name || "this branch"}.`}
          />
        ) : null}

        <Form.Item name="reason" label="Reason (optional)">
          <TextArea
            rows={2}
            placeholder={
              isAdd
                ? "e.g. Purchase received, transfer in…"
                : "e.g. Damaged, transfer out, correction…"
            }
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
