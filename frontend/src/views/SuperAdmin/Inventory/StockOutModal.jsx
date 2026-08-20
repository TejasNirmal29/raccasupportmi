// src/views/SuperAdmin/Inventory/StockOutModal.jsx
import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Form,
  Select,
  DatePicker,
  InputNumber,
  Input,
  Alert,
  Typography,
  Space,
  Tag,
  Switch,
  Flex,
  Spin,
} from "antd";
import {
  ExportOutlined,
  SearchOutlined,
  ArrowRightOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { useDebounce } from "use-debounce";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import {
  useGetInventoryItemQuery,
  useListInventoryItemsQuery,
  useListInventorySerialsQuery,
  useOutInventoryStockMutation,
  useSearchInventorySerialsQuery,
} from "@redux/api/inventoryApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import { stockStatus } from "./inventoryUtils";

const { Text, Title } = Typography;
const { TextArea } = Input;
const EMPTY_SERIALS = [];
const EMPTY_ITEMS = [];

function mergeSerialCache(prev, hits) {
  if (!hits.length && !prev.length) return prev;
  const byId = new Map(prev.map((s) => [s.id, s]));
  let changed = false;
  for (const s of hits) {
    if (byId.get(s.id) !== s) {
      byId.set(s.id, s);
      changed = true;
    }
  }
  if (!changed && byId.size === prev.length) return prev;
  return [...byId.values()];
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

export default function StockOutModal({
  open,
  onClose,
  /** When set, search/out is scoped to this inventory item */
  itemId = null,
  itemName = null,
  itemUnit = null,
  reorderLevel = null,
  hasProductCategory = false,
  fallbackQty = 0,
}) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [outStock, { isLoading }] = useOutInventoryStockMutation();
  const { branches, createBranchId, selectedBranchId, canViewAll } =
    useBranch();

  const [serialSearch, setSerialSearch] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [modeReady, setModeReady] = useState(false);
  const [debouncedSearch] = useDebounce(serialSearch, 300);
  const [debouncedItemSearch] = useDebounce(itemSearch, 300);

  const watchedBranchId = Form.useWatch("branchId", form);
  const watchedSerialIds = Form.useWatch("serialIds", form) ?? EMPTY_SERIALS;
  const watchedQty = Form.useWatch("quantity", form);
  const watchedPickedItemId = Form.useWatch("inventoryItemId", form);
  const requireSerials = Form.useWatch("requireSerials", form) ?? true;
  const linkCustomer = Form.useWatch("linkCustomer", form);
  const addWarranty = Form.useWatch("addWarranty", form);

  const branchId =
    watchedBranchId || selectedBranchId || createBranchId || undefined;
  const effectiveItemId = itemId || watchedPickedItemId || null;
  const qtyNum = Number(watchedQty) || 0;

  const { data: searchRes, isFetching: searching } =
    useSearchInventorySerialsQuery(
      {
        search: debouncedSearch || undefined,
        status: "IN_STOCK",
        branchId: branchId || undefined,
        inventoryItemId: effectiveItemId || undefined,
        limit: 40,
      },
      { skip: !open || !requireSerials },
    );

  const { data: catalogRes, isFetching: catalogSearching } =
    useListInventoryItemsQuery(
      {
        page: 1,
        limit: 25,
        search: debouncedItemSearch || undefined,
        branchId: branchId || undefined,
      },
      { skip: !open || Boolean(itemId) || requireSerials },
    );

  const { data: stockRes, isFetching: stockLoading } = useGetInventoryItemQuery(
    { id: effectiveItemId, branchId },
    { skip: !open || !effectiveItemId || !branchId },
  );

  const { data: serialsRes, isFetching: serialsLoading } =
    useListInventorySerialsQuery(
      { id: effectiveItemId, branchId },
      { skip: !open || !effectiveItemId || !branchId },
    );

  const searchHits = Array.isArray(searchRes?.data)
    ? searchRes.data
    : EMPTY_SERIALS;
  const catalogRows = Array.isArray(catalogRes?.data?.data)
    ? catalogRes.data.data
    : EMPTY_ITEMS;
  const listedSerials = Array.isArray(serialsRes?.data)
    ? serialsRes.data
    : EMPTY_SERIALS;

  const [pickedCache, setPickedCache] = useState(EMPTY_SERIALS);
  useEffect(() => {
    if (!open) {
      setPickedCache((prev) => (prev.length === 0 ? prev : EMPTY_SERIALS));
      return;
    }
    setPickedCache((prev) => mergeSerialCache(prev, searchHits));
  }, [open, searchHits]);

  const selectedSerials = useMemo(
    () => pickedCache.filter((s) => watchedSerialIds.includes(s.id)),
    [pickedCache, watchedSerialIds],
  );

  const inStockSerialCount = useMemo(
    () => listedSerials.filter((s) => s.status === "IN_STOCK").length,
    [listedSerials],
  );

  const branchQty =
    stockRes?.data?.branchQuantity != null
      ? Number(stockRes.data.branchQuantity)
      : effectiveItemId && branchId
        ? Number(fallbackQty) || 0
        : 0;

  const unserializedQty = Math.max(0, branchQty - inStockSerialCount);
  const itemMeta = stockRes?.data;
  const resolvedName = itemName || itemMeta?.name || null;
  const resolvedUnit = itemUnit || itemMeta?.unit || null;
  const resolvedReorder =
    reorderLevel != null ? reorderLevel : itemMeta?.reorderLevel;
  const resolvedHasCategory =
    hasProductCategory ||
    Boolean(itemMeta?.productCategoryId || itemMeta?.productCategory?.id);

  const warrantyEligible = useMemo(() => {
    if (!requireSerials) return false;
    if (resolvedHasCategory) return true;
    return selectedSerials.some(
      (s) => s.item?.productCategoryId || s.item?.productCategory?.id,
    );
  }, [requireSerials, resolvedHasCategory, selectedSerials]);

  const serialOptions = useMemo(() => {
    const byId = new Map(pickedCache.map((s) => [s.id, s]));
    for (const s of searchHits) byId.set(s.id, s);
    return [...byId.values()]
      .filter((s) => s.status === "IN_STOCK")
      .filter((s) => !branchId || s.branchId === branchId)
      .filter((s) => !effectiveItemId || s.inventoryItemId === effectiveItemId)
      .map((s) => ({
        value: s.id,
        label: `${s.serialNumber}${
          s.item?.sku || s.item?.name
            ? ` · ${s.item?.sku || s.item?.name}`
            : ""
        }`,
        serial: s,
      }));
  }, [pickedCache, searchHits, branchId, effectiveItemId]);

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: b.code ? `${b.name} (${b.code})` : b.name,
      })),
    [branches],
  );

  const itemOptions = useMemo(
    () =>
      catalogRows.map((row) => ({
        value: row.id,
        label: row.sku ? `${row.name} (${row.sku})` : row.name,
      })),
    [catalogRows],
  );

  const branchMeta = useMemo(
    () => branches.find((b) => b.id === branchId) ?? null,
    [branches, branchId],
  );

  const outQty = requireSerials ? watchedSerialIds.length : qtyNum;
  const afterQty = Math.max(0, branchQty - (outQty > 0 ? outQty : 0));
  const previewValid =
    Boolean(effectiveItemId && branchId) &&
    (requireSerials ? watchedSerialIds.length > 0 : qtyNum > 0) &&
    afterQty <= branchQty &&
    (requireSerials || qtyNum <= unserializedQty);
  const beforeStatus = stockStatus(branchQty, resolvedReorder);
  const afterStatus = stockStatus(
    previewValid ? afterQty : branchQty,
    resolvedReorder,
  );

  useEffect(() => {
    if (!open) {
      setModeReady(false);
      return;
    }
    form.setFieldsValue({
      branchId: selectedBranchId || createBranchId || branches[0]?.id,
      soldAt: dayjs(),
      linkCustomer: true,
      addWarranty: false,
      warrantyMonths: 12,
      serialIds: [],
      quantity: 1,
      requireSerials: true,
      inventoryItemId: itemId || undefined,
      customerId: undefined,
      reason: undefined,
      warrantyNotes: undefined,
    });
    setSerialSearch("");
    setItemSearch("");
    // Reset only when the modal opens — not when branch lists get a new array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || modeReady) return;
    if (!effectiveItemId) {
      setModeReady(true);
      return;
    }
    if (!branchId) return;
    if (stockLoading || serialsLoading) return;
    form.setFieldsValue({
      requireSerials: inStockSerialCount > 0,
    });
    setModeReady(true);
  }, [
    open,
    effectiveItemId,
    branchId,
    stockLoading,
    serialsLoading,
    inStockSerialCount,
    modeReady,
    form,
  ]);

  useEffect(() => {
    if (!watchedSerialIds.length) return;
    const branchesOnSerials = [
      ...new Set(selectedSerials.map((s) => s.branchId).filter(Boolean)),
    ];
    if (branchesOnSerials.length === 1 && branchesOnSerials[0]) {
      const only = branchesOnSerials[0];
      if (form.getFieldValue("branchId") !== only) {
        form.setFieldsValue({ branchId: only });
      }
    }
  }, [watchedSerialIds, selectedSerials, form]);

  useEffect(() => {
    if (linkCustomer) return;
    form.setFieldsValue({
      customerId: undefined,
      addWarranty: false,
      warrantyNotes: undefined,
    });
  }, [linkCustomer, form]);

  useEffect(() => {
    if (!open) return;
    if (requireSerials) {
      form.setFieldsValue({ quantity: undefined });
      return;
    }
    form.setFieldsValue({
      addWarranty: false,
      serialIds: [],
      quantity: form.getFieldValue("quantity") || 1,
    });
  }, [requireSerials, open, form]);

  const handleBranchChange = (value) => {
    form.setFieldsValue({ branchId: value, serialIds: [] });
    setPickedCache(EMPTY_SERIALS);
    setSerialSearch("");
  };

  const handleOk = async () => {
    try {
      const bySerial = Boolean(requireSerials);
      const fields = [
        "branchId",
        bySerial ? "serialIds" : "quantity",
        "soldAt",
        "reason",
        "linkCustomer",
      ];
      if (!itemId && !bySerial) fields.push("inventoryItemId");
      if (linkCustomer) {
        fields.push("customerId");
        if (bySerial) {
          fields.push("addWarranty", "warrantyMonths", "warrantyNotes");
        }
      }
      const values = await form.validateFields(fields);
      const withCustomer = Boolean(values.linkCustomer);
      const withWarranty =
        bySerial && withCustomer && Boolean(values.addWarranty);
      const scopedItemId = itemId || values.inventoryItemId;
      const payload = {
        ...(scopedItemId ? { id: scopedItemId } : {}),
        mode: bySerial ? "SERIAL" : "QUANTITY",
        ...(bySerial
          ? { serialIds: values.serialIds }
          : { quantity: values.quantity }),
        ...(withCustomer && values.customerId
          ? { customerId: values.customerId }
          : {}),
        branchId: values.branchId,
        soldAt: values.soldAt
          ? values.soldAt.format("YYYY-MM-DD")
          : undefined,
        addWarranty: withWarranty,
        warrantyMonths: withWarranty ? values.warrantyMonths : undefined,
        warrantyNotes: withWarranty
          ? values.warrantyNotes || undefined
          : undefined,
        reason: values.reason || undefined,
      };
      await outStock(payload).unwrap();
      const qty = bySerial ? values.serialIds.length : values.quantity;
      notify("success", {
        message: "Stock out recorded",
        description: withWarranty
          ? `${qty} serial(s) sold with warranty`
          : withCustomer
            ? bySerial
              ? `${qty} serial(s) sold`
              : `${qty} unit(s) sold`
            : bySerial
              ? `${qty} serial(s) marked out`
              : `${qty} unit(s) removed`,
      });
      form.resetFields();
      onClose();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Stock out failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const qtyReady = requireSerials
    ? watchedSerialIds.length > 0
    : qtyNum > 0 &&
      Boolean(effectiveItemId) &&
      qtyNum <= unserializedQty;
  const mixedStock = inStockSerialCount > 0 && unserializedQty > 0;

  return (
    <Modal
      open={open}
      title={
        <Space>
          <ExportOutlined style={{ color: "#dc2626" }} />
          <span>Stock out</span>
        </Space>
      }
      okText="Confirm out"
      okButtonProps={{
        loading: isLoading,
        danger: true,
        disabled:
          !branchId ||
          !qtyReady ||
          (Boolean(linkCustomer) && Boolean(addWarranty) && !warrantyEligible),
      }}
      onOk={handleOk}
      onCancel={() => {
        form.resetFields();
        onClose();
      }}
      destroyOnClose
      width={600}
    >
      {resolvedName ? (
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          Item: <Text strong>{resolvedName}</Text>
          {resolvedUnit ? ` · ${resolvedUnit}` : ""}
        </Text>
      ) : (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message="Choose serial numbers or a quantity, then confirm branch."
          description="Turn on Link to customer when this is a sale. Leave it off for a simple out."
        />
      )}

      {canViewAll && !selectedBranchId ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message="Pick a branch for this out. Stock is never shared across branches."
        />
      ) : null}

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        message={
          requireSerials ? "Serial numbers are required" : "Quantity-only out"
        }
        description={
          requireSerials
            ? "Select in-stock serial numbers. Quantity out equals the serial count."
            : "Serial numbers are optional. Stock decreases by the quantity you enter (no serial rows are updated)."
        }
      />

      {mixedStock && !requireSerials ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message={`This branch has ${inStockSerialCount} serialized unit(s) and ${unserializedQty} quantity-only unit(s). Quantity-only out cannot exceed ${unserializedQty}.`}
        />
      ) : null}

      <Form form={form} layout="vertical" preserve={false}>
        <Form.Item
          name="requireSerials"
          label="Serial numbers required"
          valuePropName="checked"
          extra={
            requireSerials
              ? "Remove stock by selecting serial numbers."
              : "Remove stock by entering a quantity. Use this when stock was added without serials."
          }
        >
          <Switch checkedChildren="Yes" unCheckedChildren="No" />
        </Form.Item>

        <Form.Item
          name="branchId"
          label={
            <Space size={6}>
              <EnvironmentOutlined />
              <span>Out from branch</span>
            </Space>
          }
          rules={[{ required: true, message: "Select a branch" }]}
        >
          <Select
            size="large"
            showSearch
            optionFilterProp="label"
            placeholder="Select branch"
            options={branchOptions}
            onChange={handleBranchChange}
          />
        </Form.Item>

        {!itemId && !requireSerials ? (
          <Form.Item
            name="inventoryItemId"
            label="Item"
            rules={[{ required: true, message: "Select an item" }]}
          >
            <Select
              size="large"
              showSearch
              filterOption={false}
              onSearch={setItemSearch}
              loading={catalogSearching}
              placeholder="Search catalog item"
              options={itemOptions}
              notFoundContent={
                catalogSearching
                  ? "Searching…"
                  : debouncedItemSearch
                    ? "No items found"
                    : "Type a name or SKU"
              }
            />
          </Form.Item>
        ) : null}

        {effectiveItemId && branchId ? (
          <div
            style={{
              marginBottom: 16,
              padding: 14,
              borderRadius: 12,
              border: "1px solid #fecaca",
              background: "#fef2f2",
            }}
          >
            <Flex align="center" justify="space-between" gap={8} wrap="wrap">
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Source
                </Text>
                <Title level={5} style={{ margin: "2px 0 0" }}>
                  {branchMeta?.name || "Select a branch"}
                </Title>
                {branchMeta?.code ? (
                  <Tag style={{ marginTop: 4 }}>{branchMeta.code}</Tag>
                ) : null}
              </div>
              {stockLoading || serialsLoading ? (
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
                    qty={previewValid ? afterQty : branchQty}
                    status={afterStatus}
                    accent="#fee2e2"
                  />
                </Flex>
              )}
            </Flex>
          </div>
        ) : null}

        {requireSerials ? (
          <Form.Item
            name="serialIds"
            label="Serial numbers"
            rules={[{ required: true, message: "Select at least one serial" }]}
            extra={
              <Space size={8} wrap>
                <Text type="secondary">
                  <SearchOutlined /> Type to search in-stock serials
                </Text>
                {watchedSerialIds.length > 0 ? (
                  <Tag color="red">Qty out: {watchedSerialIds.length}</Tag>
                ) : null}
                {selectedSerials[0]?.item?.name ? (
                  <Tag>{selectedSerials[0].item.name}</Tag>
                ) : null}
              </Space>
            }
          >
            <Select
              mode="multiple"
              size="large"
              showSearch
              filterOption={false}
              onSearch={setSerialSearch}
              loading={searching}
              placeholder="Search and select serial numbers"
              options={serialOptions}
              notFoundContent={
                searching
                  ? "Searching…"
                  : debouncedSearch
                    ? "No in-stock serials found"
                    : "Type a serial number to search"
              }
            />
          </Form.Item>
        ) : (
          <Form.Item
            name="quantity"
            label="Quantity"
            rules={[
              { required: true, message: "Enter a quantity" },
              { type: "number", min: 1, message: "Must be at least 1" },
              {
                validator: async (_, value) => {
                  const qty = Number(value) || 0;
                  if (!qty) return;
                  if (!effectiveItemId) {
                    throw new Error("Select an item first");
                  }
                  if (qty > unserializedQty) {
                    throw new Error(
                      unserializedQty === 0
                        ? inStockSerialCount > 0
                          ? "All stock at this branch is serialized. Select serial numbers instead."
                          : "No stock available at this branch."
                        : `Cannot exceed ${unserializedQty} quantity-only unit(s) at this branch.`,
                    );
                  }
                },
              },
            ]}
            extra={
              effectiveItemId
                ? `Available without serials: ${unserializedQty}${
                    resolvedUnit ? ` ${resolvedUnit}` : ""
                  }${
                    inStockSerialCount > 0
                      ? ` · ${inStockSerialCount} serialized`
                      : ""
                  }`
                : "Select a branch and item to see available quantity."
            }
          >
            <InputNumber
              min={1}
              max={unserializedQty > 0 ? unserializedQty : undefined}
              step={1}
              precision={0}
              size="large"
              style={{ width: "100%" }}
              addonAfter={resolvedUnit || "units"}
            />
          </Form.Item>
        )}

        <Form.Item
          name="linkCustomer"
          label="Link to customer"
          valuePropName="checked"
          extra={
            linkCustomer
              ? "Record who this was sold to. You can also add a warranty below when using serials."
              : "Stock will be marked out only — no customer or warranty."
          }
        >
          <Switch checkedChildren="Yes" unCheckedChildren="No" />
        </Form.Item>

        {linkCustomer ? (
          <Form.Item
            name="customerId"
            label="Customer"
            rules={[{ required: true, message: "Select a customer" }]}
          >
            <CustomerSearchSelect size="large" />
          </Form.Item>
        ) : null}

        <Form.Item name="soldAt" label="Out / sold on">
          <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
        </Form.Item>

        {linkCustomer && requireSerials ? (
          <Form.Item
            name="addWarranty"
            label="Add warranty"
            valuePropName="checked"
            extra={
              addWarranty
                ? "This out will create a warranty for the selected serials."
                : "Serials will be marked sold only — no warranty record."
            }
          >
            <Switch checkedChildren="Yes" unCheckedChildren="No" />
          </Form.Item>
        ) : null}

        {linkCustomer && !requireSerials ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 14 }}
            message="Sale will be recorded for the selected customer. Warranty requires serial numbers, so it is not available for quantity-only out."
          />
        ) : null}

        {linkCustomer && requireSerials && addWarranty && !warrantyEligible ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 14 }}
            message="This item has no product category, so a warranty cannot be created. Assign a category, or turn the toggle off to sell without warranty."
          />
        ) : null}

        {linkCustomer &&
        requireSerials &&
        addWarranty &&
        warrantyEligible ? (
          <>
            <Form.Item
              name="warrantyMonths"
              label="Warranty (months)"
              rules={[{ required: true, message: "Enter warranty months" }]}
            >
              <InputNumber min={1} max={120} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="warrantyNotes" label="Warranty notes (optional)">
              <TextArea rows={2} />
            </Form.Item>
          </>
        ) : null}

        <Form.Item name="reason" label="Reason (optional)">
          <TextArea rows={2} placeholder="e.g. Customer delivery, swap…" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
