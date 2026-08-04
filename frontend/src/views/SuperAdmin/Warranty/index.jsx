import React, { useMemo, useState } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Popconfirm,
  Select,
  Typography,
  Tooltip,
  Space,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ClearOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty } from "@components/PageStates";
import {
  useListWarrantiesQuery,
  useDeleteWarrantyMutation,
} from "@redux/api/warrantyApi";
import { useNotifier } from "@components/NotificationProvider";
import GstDownloadButton from "@components/GstDownloadButton";
import WarrantyExportButton from "./ExportButton";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  WARRANTY_STATUS_COLORS,
  WARRANTY_STATUS_OPTIONS,
  warrantyExpiryHint,
} from "./warrantyUtils";

const { Text } = Typography;
const BRAND = "var(--brand, #701a40)";

export default function WarrantyList() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const { branchQueryParam, membershipError } = useBranch();
  const { can, isSystemAdmin } = useModulePermission();
  const canCreate = can(MODULE.WARRANTY, "create");
  const canEdit = can(MODULE.WARRANTY, "edit");
  const canDelete = can(MODULE.WARRANTY, "delete") || isSystemAdmin;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(undefined);
  const [debouncedSearch] = useDebounce(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const hasFilters = Boolean(status || search);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      status,
      page,
      limit,
      branchId: branchQueryParam,
    }),
    [debouncedSearch, status, page, limit, branchQueryParam],
  );

  const { data: response, isFetching } = useListWarrantiesQuery(queryParams, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const [deleteWarranty] = useDeleteWarrantyMutation();
  const rows = response?.data?.data || [];
  const meta = response?.data?.meta;

  const handleDelete = async (id) => {
    try {
      await deleteWarranty(id).unwrap();
      notify("success", { message: "Warranty deleted successfully" });
    } catch {
      notify("error", { message: "Failed to delete warranty" });
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStatus(undefined);
    setPage(1);
  };

  const columns = [
    {
      title: "Warranty No",
      dataIndex: "warrantyNo",
      key: "warrantyNo",
      width: 140,
      render: (text) => (
        <Text strong style={{ color: BRAND }}>
          {text}
        </Text>
      ),
    },
    {
      title: "Serial Number",
      dataIndex: "serialNumber",
      key: "serialNumber",
      render: (sn) => (
        <Text copyable={Boolean(sn)} ellipsis={{ tooltip: sn }}>
          {sn || "—"}
        </Text>
      ),
    },
    {
      title: "Customer",
      dataIndex: ["customer", "companyName"],
      key: "customer",
      render: (name) => name || "—",
    },
    {
      title: "Category",
      dataIndex: ["productCategory", "name"],
      key: "category",
      width: 140,
      render: (v) => v || "—",
    },
    {
      title: "Expires",
      dataIndex: "expiresAt",
      key: "expiresAt",
      width: 150,
      render: (date, row) => {
        const hint = warrantyExpiryHint(date, row.status);
        return (
          <Flex vertical gap={0}>
            <Text>{date ? dayjs(date).format("DD-MMM-YYYY") : "—"}</Text>
            {hint ? (
              <Text
                type="secondary"
                style={{
                  fontSize: 11,
                  color:
                    row.status === "EXPIRED" || hint.startsWith("Expired")
                      ? "#dc2626"
                      : hint.includes("day")
                        ? "#ea580c"
                        : undefined,
                }}
              >
                {hint}
              </Text>
            ) : null}
          </Flex>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (s) => (
        <StatusTag status={s} colors={WARRANTY_STATUS_COLORS} />
      ),
    },
    {
      title: "Invoice",
      dataIndex: "invoiceUrl",
      key: "invoice",
      width: 90,
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (url) =>
        url ? <GstDownloadButton url={url} label="PDF" /> : "—",
    },
    {
      title: "Actions",
      key: "actions",
      width: 110,
      fixed: "right",
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space size={0}>
          <Tooltip title="View">
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              aria-label="View warranty"
              onClick={() => navigate(`/super-admin/warranty/${row.id}`)}
            />
          </Tooltip>
          {canEdit && (
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label="Edit warranty"
                onClick={() =>
                  navigate(`/super-admin/warranty/${row.id}/edit`)
                }
              />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm
              title="Delete this warranty?"
              onConfirm={() => handleDelete(row.id)}
            >
              <Tooltip title="Delete">
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label="Delete warranty"
                />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const emptyList =
    !isFetching &&
    !membershipError &&
    rows.length === 0 &&
    !hasFilters &&
    (meta?.total ?? 0) === 0;

  const emptyFiltered =
    !isFetching && !membershipError && rows.length === 0 && hasFilters;

  return (
    <AppLayout>
      <PageShell
        title="Warranties"
        subtitle="Product warranty records and invoices"
        roleTag="Warranty"
        backPath="/super-admin/home"
        extra={
          <PageActionBar>
            <WarrantyExportButton
              filters={{
                search: debouncedSearch || undefined,
                status,
                branchId: branchQueryParam,
              }}
            />
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate("/super-admin/warranty/create")}
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Create Warranty
              </Button>
            )}
          </PageActionBar>
        }
      >
        {membershipError ? (
          <PageEmpty
            title="No branch assigned"
            description="Contact an administrator to get branch access."
          />
        ) : (
          <Flex vertical gap="middle">
            <FilterBar
              extra={
                hasFilters ? (
                  <Button
                    type="link"
                    icon={<ClearOutlined />}
                    onClick={resetFilters}
                  >
                    Reset
                  </Button>
                ) : null
              }
            >
              <Input
                placeholder="Search serial, warranty no, or customer…"
                prefix={<SearchOutlined />}
                style={{ width: 300 }}
                allowClear
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              <Select
                allowClear
                placeholder="Status"
                style={{ width: 150 }}
                value={status}
                options={WARRANTY_STATUS_OPTIONS}
                onChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
              />
            </FilterBar>

            {emptyList ? (
              <PageEmpty
                title="No warranties yet"
                description="Register a warranty with serial number and invoice."
                actionLabel={canCreate ? "Create Warranty" : undefined}
                onAction={
                  canCreate
                    ? () => navigate("/super-admin/warranty/create")
                    : undefined
                }
              />
            ) : emptyFiltered ? (
              <PageEmpty
                title="No matching warranties"
                description="Try clearing filters or adjusting your search."
                actionLabel="Reset filters"
                onAction={resetFilters}
              />
            ) : (
              <Card
                className="page-table-card"
                styles={{ body: { padding: 0 } }}
              >
                <DataTable
                  dataSource={rows}
                  columns={columns}
                  meta={meta}
                  loading={isFetching || branchQueryParam === undefined}
                  rowKey="id"
                  onChange={(p, l) => {
                    setPage(p);
                    setLimit(l);
                  }}
                  onRow={(record) => ({
                    onClick: () =>
                      navigate(`/super-admin/warranty/${record.id}`),
                    style: { cursor: "pointer" },
                  })}
                />
              </Card>
            )}
          </Flex>
        )}
      </PageShell>
    </AppLayout>
  );
}
