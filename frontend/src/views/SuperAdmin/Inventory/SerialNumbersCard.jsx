// src/views/SuperAdmin/Inventory/SerialNumbersCard.jsx
import React, { useEffect, useState } from "react";
import {
  Card,
  Table,
  Button,
  Input,
  Space,
  Popconfirm,
  Typography,
  Select,
  Flex,
} from "antd";
import { PlusOutlined, DeleteOutlined, TagsOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import {
  useListInventorySerialsQuery,
  useAddInventorySerialsMutation,
  useDeleteInventorySerialMutation,
} from "@redux/api/inventoryApi";
import { useBranch } from "@contexts/BranchContext";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { SERIAL_STATUS_COLORS } from "./inventoryUtils";
import StatusTag from "@components/StatusTag";
import { useSelector } from "react-redux";

const { TextArea } = Input;
const { Text } = Typography;

export default function InventorySerialNumbersCard({ itemId, listBranchId: listBranchIdProp }) {
  const notify = useNotifier();
  const user = useSelector((s) => s.auth?.user);
  const isSystemAdmin = Boolean(user?.isSystemAdmin);
  const { branches, createBranchId } = useBranch();
  const listBranchId =
    listBranchIdProp !== undefined ? listBranchIdProp : createBranchId || undefined;
  const { data: response, isFetching } = useListInventorySerialsQuery(
    { id: itemId, branchId: listBranchId },
    { skip: !itemId },
  );
  const [addSerials, { isLoading: adding }] = useAddInventorySerialsMutation();
  const [deleteSerial] = useDeleteInventorySerialMutation();

  const [addOpen, setAddOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [branchId, setBranchId] = useState(createBranchId || undefined);

  useEffect(() => {
    if (createBranchId) setBranchId(createBranchId);
  }, [createBranchId]);

  const serials = response?.data ?? [];

  const handleAdd = async () => {
    const serialNumbers = bulkText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!serialNumbers.length) {
      notify("error", { message: "Enter at least one serial number" });
      return;
    }
    if (!branchId) {
      notify("error", { message: "Select a branch for the serial numbers" });
      return;
    }
    try {
      await addSerials({ id: itemId, serialNumbers, branchId }).unwrap();
      notify("success", {
        message: `${serialNumbers.length} serial number(s) added`,
      });
      setBulkText("");
      setAddOpen(false);
    } catch (err) {
      notify("error", {
        message: "Failed to add serial numbers",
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
          <TagsOutlined /> Serial Numbers ({serials.length})
        </Space>
      }
      bordered={false}
      style={{ borderRadius: 12, marginTop: 16 }}
      extra={
        !addOpen && (
          <Button
            size="small"
            icon={<PlusOutlined />}
            onClick={() => setAddOpen(true)}
          >
            Add Serials
          </Button>
        )
      }
    >
      {addOpen && (
        <Flex vertical gap={10} style={{ marginBottom: 16 }}>
          <Select
            placeholder="Branch (required)"
            allowClear
            style={{ maxWidth: 280 }}
            value={branchId}
            onChange={setBranchId}
            options={branches.map((b) => ({
              value: b.id,
              label: b.code ? `${b.name} (${b.code})` : b.name,
            }))}
          />
          {!createBranchId && !branchId ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Pick a branch in the header, or choose one above before adding
              serials.
            </Text>
          ) : null}
          <TextArea
            rows={3}
            placeholder="One serial number per line (or comma separated)"
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
          <Space>
            <Button type="primary" loading={adding} onClick={handleAdd}>
              Add
            </Button>
            <Button
              onClick={() => {
                setAddOpen(false);
                setBulkText("");
              }}
            >
              Cancel
            </Button>
          </Space>
        </Flex>
      )}

      <Table
        size="small"
        rowKey="id"
        loading={isFetching}
        dataSource={serials}
        pagination={serials.length > 10 ? { pageSize: 10 } : false}
        locale={{ emptyText: "No serial numbers yet" }}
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
            render: (s) => {
              return (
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
              );
            },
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
