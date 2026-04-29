// src/pages/super-admin/customers/CustomerList.jsx
import React, { useState, useMemo, useCallback } from "react";
import {
  Button,
  Card,
  Flex,
  Input,
  Space,
  Popconfirm,
  Tag,
  Typography,
  Badge,
  Tooltip,
  Select,
  Avatar,
} from "antd";
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  ClearOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import { useSelector } from "react-redux";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import {
  useListCustomersQuery,
  useDeleteCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerTypeOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import GstDownloadButton from "@components/GstDownloadButton";

const { Text } = Typography;
const PRIMARY_COLOR = "#701a40";

export default function CustomerList() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const { user } = useSelector((state) => state.auth);
  const isSystemAdmin = user?.isSystemAdmin;

  // ── Filters ────────────────────────────────────────────────────────────────
  const [filters, setFilters] = useState({
    search: "",
    categoryId: undefined,
    customerTypeId: undefined,
  });
  const [debouncedSearch] = useDebounce(filters.search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // ── API ────────────────────────────────────────────────────────────────────
  const { data: catRes } = useGetCustomerCategoryOptionsQuery();
  const { data: typeRes } = useGetCustomerTypeOptionsQuery();

  const { data: response, isFetching } = useListCustomersQuery({
    page,
    limit,
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(filters.categoryId && { categoryId: filters.categoryId }),
    ...(filters.customerTypeId && { customerTypeId: filters.customerTypeId }),
  });

  const [deleteCustomer, { isLoading: isDeleting }] =
    useDeleteCustomerMutation();

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleReset = () => {
    setFilters({
      search: "",
      categoryId: undefined,
      customerTypeId: undefined,
    });
    setPage(1);
  };

  const handleDelete = useCallback(
    async (id) => {
      try {
        await deleteCustomer(id).unwrap();
        notify("success", {
          message: "Deleted",
          description: "Customer removed.",
        });
      } catch (err) {
        notify("error", {
          message: "Error",
          description: Helpers.errorHandler(err),
        });
      }
    },
    [deleteCustomer, notify],
  );

  const hasFilters =
    filters.search || filters.categoryId || filters.customerTypeId;

  const columns = useMemo(
    () => [
      {
        title: "ID",
        dataIndex: "customerId",
        width: 90,

        render: (val) => (
          <Text code style={{ fontSize: 11 }}>
            {val}
          </Text>
        ),
      },
      {
        title: "Organization",
        dataIndex: "companyName",

        width: 200,
        render: (name, row) => (
          <Flex vertical gap={5}>
            <Text
              strong
              ellipsis={{ tooltip: name }}
              style={{ color: PRIMARY_COLOR, fontSize: 13 }}
            >
              {name}
            </Text>
            <Space size={3} wrap>
              {row.category && (
                <Tag
                  color="pink"
                  style={{ borderRadius: 10, fontSize: 10, margin: 0 }}
                >
                  {row.category.name}
                </Tag>
              )}
              {row.customerType && (
                <Tag
                  color="blue"
                  style={{ borderRadius: 10, fontSize: 10, margin: 0 }}
                >
                  {row.customerType.name}
                </Tag>
              )}
            </Space>
          </Flex>
        ),
      },
      {
        title: "Point of contact",
        width: 155,
        render: (_, row) => (
          <Flex align="flex-start" gap={8}>
            <Flex vertical style={{ minWidth: 0 }}>
              <Text strong ellipsis style={{ fontSize: 13 }}>
                {row.pocName}
              </Text>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {row.pocPhone}
              </Text>
            </Flex>
          </Flex>
        ),
      },
      {
        title: "Location",
        width: 110,
        render: (_, row) => (
          <Flex vertical gap={2}>
            <Space size={4}>
              <EnvironmentOutlined
                style={{ color: PRIMARY_COLOR, fontSize: 12 }}
              />
              <Text strong ellipsis style={{ fontSize: 12 }}>
                {row.city}
              </Text>
            </Space>
            <Tooltip title={row.address}>
              <Text
                type="secondary"
                ellipsis
                style={{ fontSize: 11, cursor: "default" }}
              >
                {row.address || "—"}
              </Text>
            </Tooltip>
          </Flex>
        ),
      },
      {
        title: "Product categories",
        width: 160,
        render: (_, row) => {
          const cats = row.productCategories ?? [];
          if (!cats.length)
            return (
              <Text type="secondary" style={{ fontSize: 11 }}>
                —
              </Text>
            );
          const show = cats.slice(0, 3);
          const extra = cats.length - 3;
          return (
            <Space size={3} wrap>
              {show.map((c) => (
                <Tag
                  key={c.id}
                  style={{ borderRadius: 6, fontSize: 10, margin: 0 }}
                >
                  {c.name}
                </Tag>
              ))}
              {extra > 0 && (
                <Tooltip
                  title={cats
                    .slice(3)
                    .map((c) => c.name)
                    .join(", ")}
                >
                  <Tag
                    style={{
                      borderRadius: 6,
                      fontSize: 10,
                      margin: 0,
                      background: "#fce7ef",
                      color: "#72243E",
                      borderColor: "#F4C0D1",
                      cursor: "pointer",
                    }}
                  >
                    +{extra}
                  </Tag>
                </Tooltip>
              )}
            </Space>
          );
        },
      },
      {
        title: "GST",
        width: 115,
        render: (_, row) => (
          <Flex vertical gap={4}>
            {row.gstNumber ? (
              <Text copyable style={{ fontFamily: "monospace", fontSize: 10 }}>
                {row.gstNumber}
              </Text>
            ) : (
              <Text type="secondary" style={{ fontSize: 11 }}>
                No GST
              </Text>
            )}
            <GstDownloadButton storedPath={row.gstImageUrl} notify={notify} />
          </Flex>
        ),
      },

      {
        title: "Status",
        dataIndex: "isActive",
        width: 80,
        render: (active) => (
          <Tag
            color={active ? "success" : "default"}
            style={{ borderRadius: 10, fontSize: 11 }}
          >
            {active ? "Active" : "Disabled"}
          </Tag>
        ),
      },
      {
        title: "Actions",
        align: "right",
        width: 80,
        render: (_, row) => (
          <Space size={4}>
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined style={{ color: PRIMARY_COLOR }} />}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/super-admin/customers/edit/${row.id}`);
                }}
              />
            </Tooltip>

            {isSystemAdmin && (
              <Popconfirm
                title="Delete customer?"
                description="Associated tickets may be affected."
                onConfirm={(e) => {
                  e?.stopPropagation();
                  handleDelete(row.id);
                }}
                onCancel={(e) => e?.stopPropagation()}
                okButtonProps={{ danger: true, loading: isDeleting }}
              >
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={(e) => e.stopPropagation()}
                />
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    [navigate, handleDelete, isDeleting, isSystemAdmin, notify],
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <PageShell
        title="Customer Directory"
        subtitle="Manage client relationships and system access"
        backPath="/super-admin/home"
      >
        <Flex vertical gap="middle">
          {/* Filter Bar */}
          <Card bordered={false} style={{ borderRadius: 12 }}>
            <Flex wrap="wrap" gap="middle" align="center">
              <Input
                placeholder="Search by company or POC..."
                prefix={<SearchOutlined />}
                style={{ width: 280 }}
                value={filters.search}
                onChange={(e) => {
                  setFilters((p) => ({ ...p, search: e.target.value }));
                  setPage(1);
                }}
                allowClear
              />
              <Select
                placeholder="Filter by Category"
                style={{ width: 180 }}
                allowClear
                value={filters.categoryId}
                onChange={(v) => {
                  setFilters((p) => ({ ...p, categoryId: v }));
                  setPage(1);
                }}
                options={(catRes?.data ?? []).map((c) => ({
                  label: c.name,
                  value: c.id,
                }))}
              />
              <Select
                placeholder="Filter by Type"
                style={{ width: 180 }}
                allowClear
                value={filters.customerTypeId}
                onChange={(v) => {
                  setFilters((p) => ({ ...p, customerTypeId: v }));
                  setPage(1);
                }}
                options={(typeRes?.data ?? []).map((t) => ({
                  label: t.name,
                  value: t.id,
                }))}
              />
              {hasFilters && (
                <Button
                  icon={<ClearOutlined />}
                  onClick={handleReset}
                  type="link"
                >
                  Reset Filters
                </Button>
              )}
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ marginLeft: "auto", background: PRIMARY_COLOR }}
                onClick={() => navigate("/super-admin/customers/create")}
              >
                Add New Customer
              </Button>
            </Flex>
          </Card>

          {/* Table */}
          <Card
            styles={{ body: { padding: 0 } }}
            style={{ borderRadius: 12, overflow: "hidden" }}
          >
            <DataTable
              dataSource={response?.data?.data ?? []}
              columns={columns}
              meta={response?.data?.meta}
              loading={isFetching}
              rowKey="id"
              onChange={(p, l) => {
                setPage(p);
                setLimit(l);
              }}
              onRow={(record) => ({
                onClick: () => navigate(`/super-admin/customers/${record.id}`),
                style: { cursor: "pointer" },
              })}
            />
          </Card>
        </Flex>
      </PageShell>
    </AppLayout>
  );
}
