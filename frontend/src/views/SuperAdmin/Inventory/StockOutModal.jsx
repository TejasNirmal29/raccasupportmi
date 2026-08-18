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
} from "antd";
import { ExportOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useDebounce } from "use-debounce";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import {
  useOutInventoryStockMutation,
  useSearchInventorySerialsQuery,
} from "@redux/api/inventoryApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";

const { Text } = Typography;
const { TextArea } = Input;
const EMPTY_SERIALS = [];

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

export default function StockOutModal({
  open,
  onClose,
  /** When set, search/out is scoped to this inventory item */
  itemId = null,
  itemName = null,
  hasProductCategory = false,
}) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [outStock, { isLoading }] = useOutInventoryStockMutation();
  const { branches, createBranchId, selectedBranchId, canViewAll } =
    useBranch();

  const [serialSearch, setSerialSearch] = useState("");
  const [debouncedSearch] = useDebounce(serialSearch, 300);
  const watchedBranchId = Form.useWatch("branchId", form);
  const watchedSerialIds = Form.useWatch("serialIds", form) ?? EMPTY_SERIALS;
  const linkCustomer = Form.useWatch("linkCustomer", form);
  const addWarranty = Form.useWatch("addWarranty", form);

  const branchId =
    watchedBranchId || selectedBranchId || createBranchId || undefined;

  const { data: searchRes, isFetching: searching } =
    useSearchInventorySerialsQuery(
      {
        search: debouncedSearch || undefined,
        status: "IN_STOCK",
        branchId: branchId || undefined,
        inventoryItemId: itemId || undefined,
        limit: 40,
      },
      { skip: !open },
    );

  const searchHits = Array.isArray(searchRes?.data)
    ? searchRes.data
    : EMPTY_SERIALS;

  // Keep previously selected serials visible in the Select even if not in latest search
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

  const warrantyEligible = useMemo(() => {
    if (hasProductCategory) return true;
    return selectedSerials.some(
      (s) => s.item?.productCategoryId || s.item?.productCategory?.id,
    );
  }, [hasProductCategory, selectedSerials]);

  const serialOptions = useMemo(() => {
    const byId = new Map(pickedCache.map((s) => [s.id, s]));
    for (const s of searchHits) byId.set(s.id, s);
    return [...byId.values()]
      .filter((s) => s.status === "IN_STOCK")
      .filter((s) => !branchId || s.branchId === branchId)
      .filter((s) => !itemId || s.inventoryItemId === itemId)
      .map((s) => ({
        value: s.id,
        label: `${s.serialNumber}${
          s.item?.sku || s.item?.name
            ? ` · ${s.item?.sku || s.item?.name}`
            : ""
        }`,
        serial: s,
      }));
  }, [pickedCache, searchHits, branchId, itemId]);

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
    form.setFieldsValue({
      branchId: selectedBranchId || createBranchId || branches[0]?.id,
      soldAt: dayjs(),
      linkCustomer: true,
      addWarranty: false,
      warrantyMonths: 12,
      serialIds: [],
      customerId: undefined,
      reason: undefined,
      warrantyNotes: undefined,
    });
    setSerialSearch("");
    // Reset only when the modal opens — not when branch lists get a new array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // When serials are picked, lock branch to their branch if consistent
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

  const handleBranchChange = (value) => {
    form.setFieldsValue({ branchId: value, serialIds: [] });
    setPickedCache(EMPTY_SERIALS);
    setSerialSearch("");
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      const withCustomer = Boolean(values.linkCustomer);
      const withWarranty = withCustomer && Boolean(values.addWarranty);
      const payload = {
        ...(itemId ? { id: itemId } : {}),
        serialIds: values.serialIds,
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
      notify("success", {
        message: "Stock out recorded",
        description: withWarranty
          ? `${values.serialIds.length} serial(s) sold with warranty`
          : withCustomer
            ? `${values.serialIds.length} serial(s) sold`
            : `${values.serialIds.length} serial(s) marked out`,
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

  const qty = watchedSerialIds.length;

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
          !qty ||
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
      {itemName ? (
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          Item: <Text strong>{itemName}</Text>
        </Text>
      ) : (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message="Search serial numbers, then confirm branch and out date."
          description="Turn on Link to customer when this is a sale with customer details. Leave it off for a simple out / sold."
        />
      )}

      {canViewAll && !selectedBranchId ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message="Pick a branch for this out, or select serials that already belong to one branch."
        />
      ) : null}

      <Form form={form} layout="vertical">
        <Form.Item
          name="branchId"
          label="Branch"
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

        <Form.Item
          name="serialIds"
          label="Serial numbers"
          rules={[{ required: true, message: "Select at least one serial" }]}
          extra={
            <Space size={8} wrap>
              <Text type="secondary">
                <SearchOutlined /> Type to search in-stock serials
              </Text>
              {qty > 0 ? <Tag color="red">Qty out: {qty}</Tag> : null}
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

        <Form.Item
          name="linkCustomer"
          label="Link to customer"
          valuePropName="checked"
          extra={
            linkCustomer
              ? "Record who this was sold to. You can also add a warranty below."
              : "Serials will be marked out / sold only — no customer or warranty."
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

        {linkCustomer ? (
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

        {linkCustomer && addWarranty && !warrantyEligible ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 14 }}
            message="This item has no product category, so a warranty cannot be created. Assign a category, or turn the toggle off to sell without warranty."
          />
        ) : null}

        {linkCustomer && addWarranty && warrantyEligible ? (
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
