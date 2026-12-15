// src/pages/super-admin/customers/CustomerList.jsx
import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  Button,
  Card,
  Flex,
  Input,
  Space,
  Popconfirm,
  Tag,
  Typography,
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
  PhoneOutlined,
  UserOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { customerContactPhone } from "./customerContact";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import BulkImportModal from "@components/BulkImportModal";
import ExportButton from "./ExportButton";
import {
  useListCustomersQuery,
  useDeleteCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerTypeOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import GstDownloadButton from "@components/GstDownloadButton";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { customerBasePath, portalHomePath } from "@helpers/portalPaths";

const { Text } = Typography;
const PRIMARY_COLOR = "#701a40";

export default function CustomerList({ embedded = false }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = customerBasePath(pathname);
  const isTechnicianPortal = pathname.startsWith("/technician");
  const notify = useNotifier();
  const { can, isSystemAdmin } = useModulePermission();
  const canViewCustomers = can(MODULE.CUSTOMERS, "view");
  const canView = canViewCustomers || can(MODULE.CUSTOMER_POS, "view");
  const canCreate = can(MODULE.CUSTOMERS, "create");
  const canEdit = can(MODULE.CUSTOMERS, "edit");
  const isCreateOnly = !canView && canCreate;
  const [bulkOpen, setBulkOpen] = useState(false);

  useEffect(() => {
    if (isCreateOnly) {
      navigate(`${base}/create`, { replace: true });
    }
  }, [isCreateOnly, navigate, base]);

  const [filters, setFilters] = useState({
    search: "",
    categoryId: undefined,
    customerTypeId: undefined,
  });
  const [debouncedSearch] = useDebounce(filters.search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const { data: catRes } = useGetCustomerCategoryOptionsQuery();
  const { data: typeRes } = useGetCustomerTypeOptionsQuery();

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      ...(debouncedSearch && { search: debouncedSearch }),
      ...(filters.categoryId && { categoryId: filters.categoryId }),
      ...(filters.customerTypeId && { customerTypeId: filters.customerTypeId }),
    }),
    [page, limit, debouncedSearch, filters.categoryId, filters.customerTypeId],
  );

  const { data: response, isFetching, refetch } = useListCustomersQuery(
    queryParams,
    { skip: !canView },
  );

  const [deleteCustomer, { isLoading: isDeleting }] =
    useDeleteCustomerMutation();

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
        width: 110,
        render: (val) => (
          <Text
            code
            copyable={{ tooltips: false }}
            style={{ fontSize: 10, whiteSpace: "nowrap" }}
          >
            {val}
          </Text>
        ),
      },
      {
        title: "Organization",
        dataIndex: "companyName",
        width: 220,
        render: (name, row) => (
          <Flex vertical gap={4}>
            <Text
              strong
              ellipsis={{ tooltip: name }}
              style={{ color: PRIMARY_COLOR, fontSize: 13, maxWidth: 200 }}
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
        title: "Point of Contact",
        width: 170,
        render: (_, row) => (
          <Flex vertical gap={2}>
            <Flex align="center" gap={5}>
              <UserOutlined style={{ color: PRIMARY_COLOR, fontSize: 11 }} />
              <Text strong ellipsis style={{ fontSize: 12, maxWidth: 140 }}>
                {row.pocName || "—"}
              </Text>
            </Flex>
            {customerContactPhone(row) && (
              <Flex align="center" gap={5}>
                <PhoneOutlined style={{ color: "#888", fontSize: 11 }} />
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {customerContactPhone(row)}
                </Text>
              </Flex>
            )}
            {row.secondaryPocName && (
              <Text
                type="secondary"
                ellipsis={{ tooltip: row.secondaryPocName }}
                style={{ fontSize: 11, maxWidth: 160 }}
              >
                Secondary: {row.secondaryPocName}
                {row.secondaryPocPhone ? ` · ${row.secondaryPocPhone}` : ""}
              </Text>
            )}
          </Flex>
        ),
      },
      {
        title: "Location",
        width: 160,
        render: (_, row) => (
          <Flex vertical gap={2}>
            <Flex align="center" gap={4}>
              <EnvironmentOutlined
                style={{ color: PRIMARY_COLOR, fontSize: 11 }}
              />
              <Text strong style={{ fontSize: 12 }}>
                {row.city || "—"}
              </Text>
            </Flex>
            <Tooltip title={row.address}>
              <Text
                type="secondary"
                ellipsis
                style={{ fontSize: 11, maxWidth: 145, cursor: "default" }}
              >
                {row.address || "—"}
              </Text>
            </Tooltip>
          </Flex>
        ),
      },
      {
        title: "Product Categories",
        width: 170,
        render: (_, row) => {
          const cats = row.productCategories ?? [];
          if (!cats.length)
            return (
              <Text type="secondary" style={{ fontSize: 11 }}>
                —
              </Text>
            );
          const show = cats.slice(0, 2);
          const extra = cats.length - 2;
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
                    .slice(2)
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
        width: 140,
        render: (_, row) => (
          <Flex vertical gap={3}>
            {row.gstNumber ? (
              <Text
                copyable={{ tooltips: ["Copy GST", "Copied!"] }}
                style={{
                  fontFamily: "monospace",
                  fontSize: 10,
                  whiteSpace: "nowrap",
                }}
              >
                {row.gstNumber}
              </Text>
            ) : (
              <Text type="secondary" style={{ fontSize: 11 }}>
                No GST
              </Text>
            )}
            {!isTechnicianPortal && (
              <GstDownloadButton storedPath={row.gstImageUrl} notify={notify} />
            )}
          </Flex>
        ),
      },
      {
        title: "Status",
        dataIndex: "isActive",
        width: 85,
        align: "center",
        render: (active) => (
          <Tag
            color={active ? "success" : "default"}
            style={{ borderRadius: 10, fontSize: 11, margin: 0 }}
          >
            {active ? "Active" : "Disabled"}
          </Tag>
        ),
      },
      {
        title: "",
        align: "right",
        width: 70,
        render: (_, row) => (
          <Space size={2}>
            {canEdit && <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined style={{ color: PRIMARY_COLOR }} />}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`${base}/edit/${row.id}`);
                }}
              />
            </Tooltip>}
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
                  aria-label="Delete customer"
                  title="Delete customer"
                  onClick={(e) => e.stopPropagation()}
                />
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    [navigate, handleDelete, isDeleting, isSystemAdmin, notify, canEdit, base],
  );

  const body = (
    <>

      <PageShell
        embedded={embedded}
        title="Customer Directory"
        subtitle="Manage client relationships and system access"
        backPath={portalHomePath(pathname)}
        extra={
          <PageActionBar>
            {canViewCustomers && (
              <ExportButton
                filters={{
                  search: debouncedSearch || undefined,
                  categoryId: filters.categoryId,
                  customerTypeId: filters.customerTypeId,
                }}
              />
            )}
            {canCreate && (
              <Button icon={<UploadOutlined />} onClick={() => setBulkOpen(true)}>
                Bulk upload
              </Button>
            )}
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: PRIMARY_COLOR }}
                onClick={() => navigate(`${base}/create`)}
              >
                Add New Customer
              </Button>
            )}
          </PageActionBar>
        }
      >
        <Flex vertical gap="middle">
          <FilterBar
            extra={
              hasFilters ? (
                <Button icon={<ClearOutlined />} onClick={handleReset} type="link">
                  Reset
                </Button>
              ) : null
            }
          >
            <Input
              placeholder="Search all branches by company or POC..."
              prefix={<SearchOutlined />}
              style={{ width: 260 }}
              value={filters.search}
              onChange={(e) => {
                setFilters((p) => ({ ...p, search: e.target.value }));
                setPage(1);
              }}
              allowClear
            />
            <Select
              placeholder="Filter by Category"
              style={{ width: 170 }}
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
              style={{ width: 170 }}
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
          </FilterBar>

          <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
            <DataTable
              dataSource={response?.data?.data ?? []}
              columns={columns}
              meta={response?.data?.meta}
              loading={isFetching}
              rowKey="id"
              scroll={{ x: 1100 }}
              onChange={(p, l) => {
                setPage(p);
                setLimit(l);
              }}
              onRow={(record) => ({
                onClick: () => navigate(`${base}/${record.id}`),
                style: { cursor: "pointer" },
              })}
            />
          </Card>
        </Flex>
      </PageShell>

      <BulkImportModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk upload customers"
        templateUrl="/bulkCustomers/template"
        uploadUrl="/bulkCustomers/upload"
        templateFilename="customer-bulk-template.xlsx"
        entityLabel="customers"
        accent={PRIMARY_COLOR}
        requiredFields={[
          "Company Name",
          "Contact Person",
          "Phone",
          "Email",
          "City",
          "Category",
          "Customer Type",
        ]}
        optionalFields={["Address", "GST Number"]}
        tips={[
          "Fill only tab 1_Fill_Customers. Use Category / Customer Type dropdowns.",
          "Phone: 10 digits starting with 6–9. Keep the blue header row.",
          "Upload the whole .xlsx — other tabs are lists/help only.",
        ]}
        onSuccess={() => refetch()}
      />
        </>
  );

  if (embedded) return body;

  return <AppLayout>{body}</AppLayout>;
}
