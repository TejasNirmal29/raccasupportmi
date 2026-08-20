// src/views/SuperAdmin/Inventory/SerialNumbersCard.jsx
import React, { useMemo, useState } from "react";
import {
  Alert,
  Card,
  Empty,
  Input,
  Table,
  Button,
  Space,
  Popconfirm,
  Typography,
  Modal,
  Form,
  Tag,
  Tooltip,
  Flex,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  SearchOutlined,
  TagsOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
  useListInventorySerialsQuery,
  useDeleteInventorySerialMutation,
  useUpdateInventorySerialMutation,
} from "@redux/api/inventoryApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { SERIAL_STATUS_COLORS } from "./inventoryUtils";
import StatusTag from "@components/StatusTag";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Text } = Typography;

export default function InventorySerialNumbersCard({
  itemId,
  listBranchId: listBranchIdProp,
}) {
  const notify = useNotifier();
  const { can, isSystemAdmin, isSuperAdmin, isTechnician } = useModulePermission();
  const canEdit = can(MODULE.INVENTORY, "edit") && isSuperAdmin && !isTechnician;
  const { branches } = useBranch();
  const { data: response, isFetching } = useListInventorySerialsQuery(
    { id: itemId, branchId: listBranchIdProp },
    { skip: !itemId },
  );
  const [deleteSerial] = useDeleteInventorySerialMutation();
  const [updateSerial, { isLoading: saving }] =
    useUpdateInventorySerialMutation();
  const [editRow, setEditRow] = useState(null);
  const [search, setSearch] = useState("");
  const [form] = Form.useForm();

  const serials = response?.data ?? [];
  const inStockCount = serials.filter((s) => s.status === "IN_STOCK").length;
  const soldCount = serials.filter((s) => s.status === "SOLD").length;
  const retiredCount = serials.filter((s) => s.status === "RETIRED").length;
  const canRetireAny = isSystemAdmin || isTechnician;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return serials;
    return serials.filter((row) => {
      const branchName =
        branches.find((b) => b.id === row.branchId)?.name || row.branchId || "";
      return [row.serialNumber, row.status, branchName, row.customer?.companyName]
        .filter(Boolean)
        .some((part) => String(part).toLowerCase().includes(q));
    });
  }, [serials, search, branches]);

  const openEdit = (row) => {
    setEditRow(row);
    form.setFieldsValue({ serialNumber: row.serialNumber });
  };

  const handleEdit = async () => {
    try {
      const values = await form.validateFields();
      await updateSerial({
        id: itemId,
        serialId: editRow.id,
        serialNumber: values.serialNumber,
      }).unwrap();
      notify("success", { message: "Serial number updated" });
      setEditRow(null);
      form.resetFields();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Could not update serial",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDelete = async (serialId) => {
    try {
      await deleteSerial({ id: itemId, serialId }).unwrap();
      notify("success", { message: "Serial number deleted from stock" });
    } catch (err) {
      notify("error", {
        message: "Could not delete serial",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Card
      title={
        <Flex align="center" gap={8} wrap="wrap">
          <TagsOutlined style={{ color: "#701a40" }} />
          <span>Serial numbers</span>
          <Tag color="green">{inStockCount} in stock</Tag>
          {soldCount > 0 && <Tag>{soldCount} sold</Tag>}
          {retiredCount > 0 && <Tag>{retiredCount} retired</Tag>}
        </Flex>
      }
      bordered={false}
      style={{ borderRadius: 12, marginTop: 16 }}
      extra={
        serials.length > 0 ? (
          <Input
            allowClear
            size="small"
            placeholder="Search serial, branch, customer"
            prefix={<SearchOutlined style={{ color: "#9ca3af" }} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 240 }}
          />
        ) : null
      }
    >
      {isTechnician && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12, borderRadius: 8 }}
          message="You can delete in-stock serials"
          description="Sold serials stay on the record. Item name, SKU, and pricing cannot be edited from here."
        />
      )}

      <Table
        size="small"
        rowKey="id"
        loading={isFetching}
        dataSource={filtered}
        pagination={filtered.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                search
                  ? "No serials match your search"
                  : "No serial numbers yet. Add stock to register serials."
              }
            />
          ),
        }}
        columns={[
          {
            title: "Serial No",
            dataIndex: "serialNumber",
            render: (v) => <Text copyable={{ text: v }}>{v}</Text>,
          },
          {
            title: "Status",
            dataIndex: "status",
            width: 110,
            render: (s) => (
              <StatusTag
                status={s}
                label={
                  s === "IN_STOCK"
                    ? "In stock"
                    : s === "SOLD"
                      ? "Sold"
                      : s === "RETIRED"
                        ? "Retired"
                        : s
                }
                colors={SERIAL_STATUS_COLORS}
              />
            ),
          },
          {
            title: "Branch",
            key: "branch",
            width: 140,
            render: (_, row) =>
              branches.find((b) => b.id === row.branchId)?.name ||
              row.branchId ||
              "—",
          },
          {
            title: "Customer",
            key: "customer",
            render: (_, row) => row.customer?.companyName || "—",
          },
          {
            title: "Warranty End",
            dataIndex: "warrantyEnd",
            width: 130,
            render: (d) => (d ? dayjs(d).format("DD-MMM-YYYY") : "—"),
          },
          {
            title: "Actions",
            key: "actions",
            width: canRetireAny ? 148 : 90,
            render: (_, row) => {
              const canFix = canEdit && row.status === "IN_STOCK";
              const canRetire = canRetireAny && row.status === "IN_STOCK";
              if (!canFix && !canRetire) {
                return (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    —
                  </Text>
                );
              }
              return (
                <Space size={4}>
                  {canFix ? (
                    <Tooltip title="Correct a mistyped serial">
                      <Button
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        aria-label="Edit serial number"
                        onClick={() => openEdit(row)}
                      >
                        Edit
                      </Button>
                    </Tooltip>
                  ) : null}
                  {canRetire ? (
                    <Popconfirm
                      title={`Delete ${row.serialNumber}?`}
                      description="This removes 1 unit from branch stock. This cannot be undone."
                      okText="Delete"
                      okButtonProps={{ danger: true }}
                      cancelText="Keep"
                      onConfirm={() => handleDelete(row.id)}
                    >
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        aria-label="Delete serial number"
                      >
                        Delete
                      </Button>
                    </Popconfirm>
                  ) : null}
                </Space>
              );
            },
          },
        ]}
      />

      <Modal
        open={Boolean(editRow)}
        title="Correct serial number"
        okText="Save"
        okButtonProps={{ loading: saving }}
        onOk={handleEdit}
        onCancel={() => {
          setEditRow(null);
          form.resetFields();
        }}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="serialNumber"
            label="Serial number"
            extra="Use this only to fix a typing mistake. To take a unit out of stock, use Delete."
            rules={[
              { required: true, message: "Enter the serial number" },
              { max: 120, message: "Maximum 120 characters" },
            ]}
          >
            <Input size="large" placeholder="Correct serial number" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
