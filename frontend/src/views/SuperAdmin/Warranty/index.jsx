import React, { useState } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Tag,
  Popconfirm,
  Select,
  Typography,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  FilterFilled,
  ClearOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import {
  useListWarrantiesQuery,
  useDeleteWarrantyMutation,
} from "@redux/api/warrantyApi";
import { useNotifier } from "@components/NotificationProvider";
import GstDownloadButton from "@components/GstDownloadButton";
import WarrantyExportButton from "./ExportButton";

const { Text } = Typography;

const THEME = { primary: "#701a40", borderRadius: 12 };

export default function WarrantyList() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(undefined);
  const [debouncedSearch] = useDebounce(search, 600);
  const [pagination, setPagination] = useState({ page: 1, limit: 10 });
  const hasFilters = Boolean(status || search);
  const { data: response, isFetching } = useListWarrantiesQuery({
    search: debouncedSearch || undefined,
    status,
    page: pagination.page,
    limit: pagination.limit,
  });

  const [deleteWarranty] = useDeleteWarrantyMutation();

  const handleDelete = async (id) => {
    try {
      await deleteWarranty(id).unwrap();
      notify("success", { message: "Warranty deleted successfully" });
    } catch (err) {
      notify("error", { message: "Failed to delete warranty" });
    }
  };
  const resetFilters = () => {
    setSearch("");
    setStatus(undefined);
    setPagination({ page: 1, limit: 10 });
  };

  const getColumnFilterProps = (label, options = []) => ({
    filterIcon: (filtered) => (
      <FilterFilled style={{ color: filtered ? THEME.primary : "#bfbfbf" }} />
    ),
    filterDropdown: ({
      setSelectedKeys,
      selectedKeys,
      confirm,
      clearFilters,
    }) => (
      <Card
        size="small"
        bordered={false}
        style={{ padding: 6, boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Select
          allowClear
          placeholder={`Select ${label}`}
          value={selectedKeys[0]}
          onChange={(val) => setSelectedKeys(val ? [val] : [])}
          style={{ width: 180, marginBottom: 8 }}
          options={options}
        />

        <Flex justify="space-between">
          <Button
            type="link"
            size="small"
            danger
            onClick={() => {
              clearFilters();
              confirm();
            }}
          >
            Reset
          </Button>

          <Button
            type="primary"
            size="small"
            style={{ background: THEME.primary }}
            onClick={() => confirm()}
          >
            Apply
          </Button>
        </Flex>
      </Card>
    ),
  });

  const columns = [
    {
      title: "Warranty No",
      dataIndex: "warrantyNo",
      key: "warrantyNo",
      render: (text) => (
        <Text strong style={{ color: THEME.primary }}>
          {text}
        </Text>
      ),
    },
    {
      title: "Serial Number",
      dataIndex: "serialNumber",
      key: "serialNumber",
      render: (sn) => (
        <Text copyable ellipsis={{ tooltip: sn }}>
          {sn}
        </Text>
      ),
    },
    {
      title: "Customer",
      dataIndex: ["customer", "companyName"],
      key: "customer",
      render: (name) => (
        <Text style={{ fontSize: "13px" }}>{name || "N/A"}</Text>
      ),
    },
    {
      title: "Category",
      dataIndex: ["productCategory", "name"],
      key: "category",
    },
    {
      title: "Exp. Date",
      dataIndex: "expiresAt",
      key: "expiresAt",
      render: (date) => (date ? dayjs(date).format("DD-MMM-YYYY") : "N/A"),
    },

    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 140,

      ...getColumnFilterProps("Status", [
        { label: "Active", value: "ACTIVE" },
        { label: "Expired", value: "EXPIRED" },
        { label: "Void", value: "VOID" },
      ]),

      filteredValue: status ? [status] : null,

      render: (status) => {
        const colors = { ACTIVE: "green", EXPIRED: "orange", VOID: "red" };
        return (
          <Tag color={colors[status]} style={{ borderRadius: 4 }}>
            {status}
          </Tag>
        );
      },
    },

    {
      title: "Invoice",
      dataIndex: "invoiceUrl",
      key: "invoice",
      width: 100,
      render: (url) => (
        <GstDownloadButton storedPath={url} type="invoice" notify={notify} />
      ),
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 120,
      render: (_, row) => (
        <Flex gap={16} align="center">
          <EditOutlined
            style={{ color: THEME.primary, cursor: "pointer" }}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/super-admin/warranty/${row.id}/edit`);
            }}
          />

          <Popconfirm
            title="Delete this record?"
            onConfirm={(e) => {
              e?.stopPropagation(); // 👈 important
              handleDelete(row.id);
            }}
            onCancel={(e) => e?.stopPropagation()} // 👈 prevent row click on cancel
          >
            <DeleteOutlined
              style={{ color: "#ff4d4f", cursor: "pointer" }}
              onClick={(e) => e.stopPropagation()} // 👈 important
            />
          </Popconfirm>
        </Flex>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Warranties"
        subtitle="Manage product warranty records"
        backPath="/super-admin/home"
      >
        <Card style={{ marginBottom: 16, borderRadius: THEME.borderRadius }}>
          <Flex justify="space-between" gap={16} wrap="wrap">
            <Flex gap={12}>
              <Input
                placeholder="Search serial or customer..."
                prefix={<SearchOutlined />}
                style={{ width: 300 }}
                allowClear
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
              />

              {hasFilters && (
                <Button
                  type="link"
                  danger
                  icon={<ClearOutlined />}
                  onClick={resetFilters}
                >
                  Clear Filters
                </Button>
              )}
            </Flex>
            <Flex gap={8}>
              <WarrantyExportButton
                filters={{
                  search: debouncedSearch || undefined,
                  status,
                }}
              />
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate("/super-admin/warranty/create")}
                style={{ background: THEME.primary, border: "none" }}
              >
                Create Warranty
              </Button>
            </Flex>
          </Flex>
        </Card>

        <Card
          style={{ borderRadius: THEME.borderRadius, overflow: "hidden" }}
          styles={{ body: { padding: 0 } }}
        >
          <DataTable
            dataSource={response?.data?.data || []}
            columns={columns}
            meta={response?.data?.meta}
            loading={isFetching}
            onChange={(page, limit, filters) => {
              setPagination({ page, limit });
              setStatus(filters?.status?.[0]);
            }}
            onRow={(record) => ({
              onClick: () => navigate(`/super-admin/warranty/${record.id}`), // View details on row click
              style: { cursor: "pointer" },
            })}
          />
        </Card>
      </PageShell>
    </AppLayout>
  );
}
