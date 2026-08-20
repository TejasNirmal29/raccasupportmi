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
  Switch,
} from "antd";
import {
  PlusCircleOutlined,
  ArrowRightOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import { useBranch } from "@contexts/BranchContext";
import { useGetInventoryItemQuery } from "@redux/api/inventoryApi";
import { stockStatus } from "./inventoryUtils";

const { Text, Title } = Typography;
const { TextArea } = Input;

function parseSerialLines(raw) {
  return String(raw || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function duplicateSerials(list) {
  const seen = new Set();
  const dups = [];
  for (const serial of list) {
    const key = serial.toLowerCase();
    if (seen.has(key)) dups.push(serial);
    else seen.add(key);
  }
  return dups;
}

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
  open,
  form,
  loading,
  onCancel,
  onSubmit,
  itemId,
  itemName,
  itemUnit,
  reorderLevel,
  fallbackQty = 0,
}) {
  const { branches, createBranchId, selectedBranchId, canViewAll } = useBranch();
  const watchedBranchId = Form.useWatch("branchId", form);
  const watchedQty = Form.useWatch("quantity", form);
  const requireSerials = Form.useWatch("requireSerials", form) ?? true;
  const watchedSerials = Form.useWatch("serialText", form);

  const selectedId = watchedBranchId || createBranchId || undefined;
  const needsExplicitBranch =
    canViewAll && !selectedBranchId && branches.length > 1;

  const serialNumbers = useMemo(
    () => parseSerialLines(watchedSerials),
    [watchedSerials],
  );
  const serialCount = serialNumbers.length;
  const qtyNum = Number(watchedQty) || 0;
  const dupes = duplicateSerials(serialNumbers);
  const countsMatch = qtyNum > 0 && qtyNum === serialCount && dupes.length === 0;
  const countMismatch =
    qtyNum > 0 && serialCount > 0 && qtyNum !== serialCount && dupes.length === 0;

  const countMismatchMessage = useMemo(() => {
    if (!countMismatch) return null;
    if (qtyNum > serialCount) {
      const diff = qtyNum - serialCount;
      return `Quantity is ${qtyNum} but only ${serialCount} serial number(s) entered — add ${diff} more serial${diff === 1 ? "" : "s"}.`;
    }
    const diff = serialCount - qtyNum;
    return `${serialCount} serial number(s) entered but quantity is ${qtyNum} — remove ${diff} serial${diff === 1 ? "" : "s"} or increase quantity to ${serialCount}.`;
  }, [countMismatch, qtyNum, serialCount]);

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

  const afterQty =
    branchQty + (requireSerials ? (countsMatch ? qtyNum : 0) : qtyNum);
  const beforeStatus = stockStatus(branchQty, reorderLevel);
  const afterStatus = stockStatus(afterQty, reorderLevel);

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

  useEffect(() => {
    if (!open) return;
    if (!requireSerials) {
      form.setFieldsValue({ serialText: "" });
    }
  }, [open, requireSerials, form]);

  useEffect(() => {
    if (!open) return;
    if (form.getFieldValue("requireSerials") === undefined) {
      form.setFieldsValue({ requireSerials: true });
    }
  }, [open, form]);

  return (
    <Modal
      open={open}
      title={
        <Space>
          <PlusCircleOutlined style={{ color: "#16a34a" }} />
          <span>Add stock</span>
        </Space>
      }
      okText="Add to branch"
      okButtonProps={{
        loading,
        disabled:
          !selectedId || (requireSerials ? !countsMatch : !(qtyNum > 0)),
        style: { background: "#16a34a", borderColor: "#16a34a" },
      }}
      onOk={onSubmit}
      onCancel={onCancel}
      destroyOnClose
      width={560}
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

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        message={requireSerials ? "Serial numbers are required" : "Quantity-only add"}
        description={
          requireSerials
            ? "Enter serial numbers and quantity. Quantity must equal the serial count."
            : "Serial numbers are optional. Stock will increase by quantity only (no serial rows are created)."
        }
      />

      <Form form={form} layout="vertical" style={{ marginTop: 4 }}>
        <Form.Item
          name="requireSerials"
          label="Serial numbers required"
          valuePropName="checked"
          extra={
            requireSerials
              ? "You must enter exact quantity serial numbers."
              : "Quantity-only add: stock increases by quantity without serial rows."
          }
        >
          <Switch checkedChildren="Yes" unCheckedChildren="No" />
        </Form.Item>

        <Form.Item
          name="branchId"
          label={
            <Space size={6}>
              <EnvironmentOutlined />
              <span>Add stock to branch</span>
            </Space>
          }
          rules={[{ required: true, message: "Select which branch" }]}
          extra={
            branchMeta
              ? `Stock and serials will go into ${branchMeta.name}${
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
            border: "1px solid #bbf7d0",
            background: "#f0fdf4",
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
              <Flex
                align="center"
                gap={10}
                style={{ flex: 1, justifyContent: "flex-end" }}
              >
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
                  accent="#dcfce7"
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
            { type: "number", min: 1, message: "Must be at least 1" },
            {
              validator: async (_, value) => {
                const qty = Number(value) || 0;
                if (!requireSerials) return;
                const list = parseSerialLines(form.getFieldValue("serialText"));
                if (!list.length || !qty) return;
                const dups = duplicateSerials(list);
                if (dups.length) return;
                if (list.length !== qty) {
                  if (qty > list.length) {
                    const diff = qty - list.length;
                    throw new Error(
                      `Add ${diff} more serial number${diff === 1 ? "" : "s"} (${list.length} entered, ${qty} required).`,
                    );
                  }
                  const diff = list.length - qty;
                  throw new Error(
                    `Remove ${diff} serial number${diff === 1 ? "" : "s"} or set quantity to ${list.length}.`,
                  );
                }
              },
            },
          ]}
          extra={
            requireSerials
              ? serialCount > 0
                ? `Serials entered: ${serialCount}${
                    dupes.length
                      ? " — duplicates found"
                      : countsMatch
                        ? " — matches quantity"
                        : qtyNum > 0
                          ? " — does not match quantity"
                          : ""
                  }`
                : "Enter serial numbers below — count must match this quantity."
              : "Serial numbers are optional here. Quantity-only add is allowed."
          }
        >
          <InputNumber
            min={1}
            step={1}
            precision={0}
            size="large"
            style={{ width: "100%" }}
            addonAfter={itemUnit || "units"}
          />
        </Form.Item>

        {requireSerials ? (
          <Form.Item
            name="serialText"
            label="Serial numbers"
            rules={[
              { required: true, message: "Enter serial numbers" },
              {
                validator: async (_, value) => {
                  const list = parseSerialLines(value);
                  if (!list.length) {
                    throw new Error("Enter at least one serial number");
                  }
                  const dups = duplicateSerials(list);
                  if (dups.length) {
                    throw new Error(`Duplicate serial: ${dups[0]}`);
                  }
                  const qty = Number(form.getFieldValue("quantity")) || 0;
                  if (!qty) {
                    throw new Error("Enter quantity first");
                  }
                  if (list.length !== qty) {
                    if (qty > list.length) {
                      const diff = qty - list.length;
                      throw new Error(
                        `Add ${diff} more serial number${
                          diff === 1 ? "" : "s"
                        } (${list.length} entered, ${qty} required).`,
                      );
                    }
                    const diff = list.length - qty;
                    throw new Error(
                      `Remove ${diff} serial number${
                        diff === 1 ? "" : "s"
                      } or set quantity to ${list.length}.`,
                    );
                  }
                },
              },
            ]}
          >
            <TextArea
              rows={4}
              placeholder={"One serial per line\ne.g.\nSN-1001\nSN-1002"}
            />
          </Form.Item>
        ) : null}

        {requireSerials && dupes.length > 0 ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 14 }}
            message={`Duplicate serial: ${dupes[0]}`}
          />
        ) : requireSerials && countMismatchMessage ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 14 }}
            message={countMismatchMessage}
          />
        ) : null}

        <Form.Item name="reason" label="Reason (optional)">
          <TextArea
            rows={2}
            placeholder="e.g. Purchase received, transfer in…"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export { parseSerialLines };
