// src/views/SuperAdmin/Inventory/SerialNumbersCard.jsx
import React from "react";
import { Card, Table, Button, Space, Popconfirm, Typography } from "antd";
import { DeleteOutlined, TagsOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import {
  useListInventorySerialsQuery,
  useDeleteInventorySerialMutation,
} from "@redux/api/inventoryApi";
import { useBranch } from "@contexts/BranchContext";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { SERIAL_STATUS_COLORS } from "./inventoryUtils";
import StatusTag from "@components/StatusTag";
import { useSelector } from "react-redux";

const { Text } = Typography;

export default function InventorySerialNumbersCard({
  itemId,
  listBranchId: listBranchIdProp,
}) {
  const notify = useNotifier();
  const user = useSelector((s) => s.auth?.user);
  const isSystemAdmin = Boolean(user?.isSystemAdmin);
  const { createBranchId } = useBranch();
  const listBranchId =
    listBranchIdProp !== undefined
      ? listBranchIdProp
      : createBranchId || undefined;
  const { data: response, isFetching } = useListInventorySerialsQuery(
    { id: itemId, branchId: listBranchId },
    { skip: !itemId },
  );
  const [deleteSerial] = useDeleteInventorySerialMutation();

  const serials = response?.data ?? [];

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
          <TagsOutlined /> Serial Numbers ({serials.length})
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
            width: 80,
            render: (_, row) =>
              isSystemAdmin && row.status === "IN_STOCK" ? (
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
              ) : (
                "—"
              ),
          },
        ]}
      />
    </Card>
  );
}
