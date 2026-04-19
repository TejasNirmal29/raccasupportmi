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
  Avatar,
  Badge,
  Tooltip,
  Select,
} from "antd";
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import {
  useListCustomersQuery,
  useDeleteCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import GstDownloadButton from "./GstDownloadButton";
import { useSelector } from "react-redux";

const { Text, Title } = Typography;
const PRIMARY_COLOR = "#701a40";

export default function CustomerList() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const { user } = useSelector((state) => state.auth);

  // Mocking the user role check - replace with your actual Auth logic (e.g., useAuth hook)

  const isSystemAdmin = user.role === "SYSTEM_ADMIN";

  const [filters, setFilters] = useState({
    search: "",
    city: "",
    categoryId: undefined,
    isActive: undefined,
  });

  const [debouncedSearch] = useDebounce(filters.search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const { data: catRes } = useGetCustomerCategoryOptionsQuery();
  const { data: response, isFetching } = useListCustomersQuery({
    page,
    limit,
    search: debouncedSearch,
    city: filters.city,
    categoryId: filters.categoryId,
    isActive: filters.isActive,
  });

  const [deleteCustomer, { isLoading: isDeleting }] =
    useDeleteCustomerMutation();

  const handleReset = () => {
    setFilters({
      search: "",
      city: "",
      categoryId: undefined,
      isActive: undefined,
    });
    setPage(1);
  };

  const handleDelete = useCallback(
    async (id) => {
      try {
        await deleteCustomer(id).unwrap();
        notify("success", {
          message: "Deleted",
          description: "Customer removed successfully.",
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

  const columns = useMemo(
    () => [
      {
        title: "Customer ID",
        dataIndex: "customerId",
        width: 80,
        fixed: "left",
        render: (customerId) => <Text code>{customerId}</Text>,
      },
      {
        title: "Company & Category",
        dataIndex: "companyName",
        fixed: "left",
        width: 250,
        render: (name, row) => (
          <Flex align="center" gap="middle">
            <Flex vertical gap={0}>
              <Text strong style={{ fontSize: "14px" }}>
                {name}
              </Text>
              <Tag
                color="blue"
                style={{ fontSize: "10px", width: "fit-content", marginTop: 2 }}
              >
                {row.category?.name || "No Category"}
              </Tag>
            </Flex>
          </Flex>
        ),
      },
      {
        title: "Contact Person",
        dataIndex: "pocName",
        width: 200,
        render: (poc, row) => (
          <Flex vertical>
            <Text size="small">{poc}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {row.pocEmail}
            </Text>
          </Flex>
        ),
      },
      {
        title: "Location",
        dataIndex: "city",
        width: 150,
        render: (city) => (
          <Space>
            <EnvironmentOutlined style={{ color: "#8c8c8c" }} />
            <Text>{city}</Text>
          </Space>
        ),
      },
      {
        title: "GST Number",
        width: 180,
        render: (_, row) => (
          <Flex align="center" justify="space-between">
            <Text copyable>{row.gstNumber || "N/A"}</Text>
            <GstDownloadButton  storedPath={row.gstImageUrl} notify={notify} />
            {console.log(row)}
          </Flex>
        ),
      },
      {
        title: "Status",
        dataIndex: "isActive",
        width: 100,
        align: "center",
        render: (active) => (
          <Badge
            status={active ? "success" : "error"}
            text={active ? "Active" : "Inactive"}
          />
        ),
      },
      {
        title: "Actions",
        align: "right",
        width: 120,
        fixed: "right",
        render: (_, row) => (
          <Space>
            <Tooltip title="Edit">
              <Button
                type="text"
                icon={<EditOutlined style={{ color: PRIMARY_COLOR }} />}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/super-admin/customers/edit/${row.id}`);
                }}
              />
            </Tooltip>
            {isSystemAdmin && (
              <Popconfirm
                title="Delete Customer?"
                description="This action cannot be undone."
                onConfirm={(e) => {
                  e.stopPropagation();
                  handleDelete(row.id);
                }}
                okButtonProps={{ danger: true, loading: isDeleting }}
              >
                <Button
                  type="text"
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
    [navigate, handleDelete, isDeleting, isSystemAdmin],
  );

  return (
    <AppLayout>
      <PageShell
        title="Customer Directory"
        subtitle="Manage client accounts and compliance"
        backPath="/super-admin/home"
      >
        <Flex vertical gap="middle">
          {/* Advanced Filter Bar */}
          <Card
            bordered={false}
            styles={{ body: { padding: "16px" } }}
            style={{ borderRadius: 12 }}
          >
            <Flex wrap="wrap" gap="small" align="center">
              <Input
                placeholder="Search customers..."
                prefix={<SearchOutlined />}
                style={{ width: 280 }}
                value={filters.search}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, search: e.target.value }))
                }
              />
              <Select
                placeholder="Category"
                style={{ width: 160 }}
                allowClear
                value={filters.categoryId}
                onChange={(v) => setFilters((p) => ({ ...p, categoryId: v }))}
                options={catRes?.data?.map((c) => ({
                  label: c.name,
                  value: c.id,
                }))}
              />
              {filters.search || filters.categoryId ? (
                <Button icon={<ClearOutlined />} onClick={handleReset}>
                  Reset
                </Button>
              ) : null}

              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ marginLeft: "auto", background: PRIMARY_COLOR }}
                onClick={() => navigate("/super-admin/customers/create")}
              >
                Add Customer
              </Button>
            </Flex>
          </Card>

          {/* Table Container */}
          <Card
            bordered={false}
            styles={{ body: { padding: 0 } }}
            style={{ borderRadius: 12, overflow: "hidden" }}
          >
            <DataTable
              dataSource={response?.data?.data || []}
              columns={columns}
              meta={response?.data?.meta}
              loading={isFetching}
              rowKey="id"
              scroll={{ x: 1000 }}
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
