// src/views/SuperAdmin/Inventory/SerialNumbersCard.jsx
import React, { useState } from "react";
import {
  Card,
  Table,
  Button,
  Space,
  Popconfirm,
  Typography,
  Modal,
  Form,
  Input,
  Tooltip,
} from "antd";
import { DeleteOutlined, EditOutlined, TagsOutlined } from "@ant-design/icons";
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
import { useSelector } from "react-redux";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Text } = Typography;

export default function InventorySerialNumbersCard({
  itemId,
  listBranchId: listBranchIdProp,
}) {
  const notify = useNotifier();
  const user = useSelector((s) => s.auth?.user);
  const isSystemAdmin = Boolean(user?.isSystemAdmin);
  const { can } = useModulePermission();
  const canEdit = can(MODULE.INVENTORY, "edit");
  const { branches } = useBranch();
  const { data: response, isFetching } = useListInventorySerialsQuery(
    { id: itemId, branchId: listBranchIdProp },
    { skip: !itemId },
  );
  const [deleteSerial] = useDeleteInventorySerialMutation();
  const [updateSerial, { isLoading: saving }] =
    useUpdateInventorySerialMutation();
  const [editRow, setEditRow] = useState(null);
  const [form] = Form.useForm();

  const serials = response?.data ?? [];
  const inStockCount = serials.filter((s) => s.status === "IN_STOCK").length;
  const soldCount = serials.filter((s) => s.status === "SOLD").length;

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
        message: "Failed to update serial",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDelete = async (serialId) => {
    try {
      await deleteSerial({ id: itemId, serialId }).unwrap();
      notify("success", { message: "Serial number retired" });
    } catch (err) {
      notify("error", {
        message: "Failed to retire serial",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Card
      title={
        <Space>
          <TagsOutlined /> Serial numbers ({inStockCount} in stock
          {soldCount > 0 ? ` · ${soldCount} sold` : ""})
        </Space>
      }
      bordered={false}
      style={{ borderRadius: 12, marginTop: 16 }}
      extra={
        <Text type="secondary" style={{ fontSize: 12 }}>
          Add serials via Add stock
        </Text>
      }
    >
      <Table
        size="small"
        rowKey="id"
        loading={isFetching}
        dataSource={serials}
        pagination={serials.length > 10 ? { pageSize: 10 } : false}
        locale={{ emptyText: "No serial numbers yet — use Add stock" }}
        columns={[
          {
            title: "Serial No",
            dataIndex: "serialNumber",
            render: (v) => <Text copyable>{v}</Text>,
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
            width: 90,
            render: (_, row) => {
              const canFix = canEdit && row.status === "IN_STOCK";
              const canRetire = isSystemAdmin && row.status === "IN_STOCK";
              if (!canFix && !canRetire) return "—";
              return (
                <Space size={0}>
                  {canFix ? (
                    <Tooltip title="Edit serial">
                      <Button
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        aria-label="Edit serial number"
                        onClick={() => openEdit(row)}
                      />
                    </Tooltip>
                  ) : null}
                  {canRetire ? (
                    <Popconfirm
                      title="Retire this serial number?"
                      description="Branch stock will decrease by 1 if this serial is in stock."
                      onConfirm={() => handleDelete(row.id)}
                    >
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        aria-label="Retire serial number"
                      />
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
        title="Edit serial number"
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
