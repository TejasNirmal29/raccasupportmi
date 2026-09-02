import React, { useMemo, useState } from "react";
import { Input, Button, Card, Tag, Select, Popconfirm, Tooltip, Space } from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
  ClearOutlined,
  EyeOutlined,
  EditOutlined,
  FilePdfOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";
import { useDebounce } from "use-debounce";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import { PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import {
  useListCustomerPosQuery,
  useDeleteCustomerPoMutation,
} from "@redux/api/customerPoApi";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  customerPoBasePath,
  purchaseOrderBasePath,
} from "@helpers/portalPaths";

const BRAND = "#701a40";
const EMPTY = "\u2014";

const STATUS_COLORS = {
  RECEIVED: "processing",
  LINKED: "success",
  ARCHIVED: "default",
};

export default function CustomerPoList({ embedded = false }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const customerPoBase = customerPoBasePath(pathname);
  const poHubPath = `${purchaseOrderBasePath(pathname)}?tab=customer`;
  const notify = useNotifier();
  const { can, isSystemAdmin } = useModulePermission();
  const canCreate = can(MODULE.CUSTOMER_POS, "create");
  const canEdit = can(MODULE.CUSTOMER_POS, "edit");
  const { branchQueryParam, membershipError } = useBranch();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [status, setStatus] = useState(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [deletePo] = useDeleteCustomerPoMutation();

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status,
      branchId: branchQueryParam,
    }),
    [page, limit, debouncedSearch, status, branchQueryParam],
  );

  const { data: response, isFetching } = useListCustomerPosQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;
  const hasFilters = Boolean(search || status);

  const handleReset = () => {
    setSearch("");
    setStatus(undefined);
    setPage(1);
  };

  const handleDelete = async (id) => {
    try {
      await deletePo(id).unwrap();
      notify("success", { message: "Customer PO deleted" });
    } catch (err) {
      notify("error", {
        message: "Delete failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const openDetail = (id) => navigate(`${customerPoBase}/${id}`);

  const columns = [
    {
      title: "PO Number",
      dataIndex: "poNumber",
      key: "poNumber",
      width: 140,
    },
    {
      title: "Customer",
      key: "customer",
      render: (_, row) =>
        row.customer?.companyName || row.customer?.pocName || EMPTY,
    },
    {
      title: "Quotation",
      key: "quotation",
      width: 140,
      render: (_, row) => row.quotation?.quoteNo || EMPTY,
    },
    {
      title: "Branch",
      key: "branch",
      width: 140,
      render: (_, row) => row.branch?.name || EMPTY,
    },
    {
      title: "Received",
      dataIndex: "receivedDate",
      key: "receivedDate",
      width: 120,
      render: (v) => (v ? dayjs(v).format("DD-MMM-YYYY") : EMPTY),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (s) => <Tag color={STATUS_COLORS[s] ?? "default"}>{s}</Tag>,
    },
    {
      title: "File",
      dataIndex: "fileName",
      key: "fileName",
      width: 160,
      render: (v, row) =>
        row.filePath ? (
          <Space size={4}>
            <FilePdfOutlined style={{ color: BRAND }} />
            <span
              style={{
                maxWidth: 120,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                display: "inline-block",
                verticalAlign: "bottom",
              }}
              title={v || "Attached"}
            >
              {v || "Attached"}
            </span>
          </Space>
        ) : (
          EMPTY
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 120,
      fixed: "right",
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space>
          <Tooltip title="View">
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              aria-label="View customer PO"
              onClick={() => openDetail(row.id)}
            />
          </Tooltip>
          {canEdit ? (
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label="Edit customer PO"
                onClick={() =>
                  navigate(`${customerPoBase}/${row.id}/edit`)
                }
              />
            </Tooltip>
          ) : null}
          {isSystemAdmin ? (
            <Popconfirm
              title="Delete this customer PO?"
              onConfirm={() => handleDelete(row.id)}
            >
              <Tooltip title="Delete">
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label="Delete customer PO"
                />
              </Tooltip>
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];

  const body = (
    <>
      <FilterBar
        extra={
          hasFilters ? (
            <Button type="link" icon={<ClearOutlined />} onClick={handleReset}>
              Reset
            </Button>
          ) : null
        }
      >
        <Input
          placeholder="Search PO number..."
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 260 }}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          allowClear
          placeholder="Status"
          style={{ width: 160 }}
          options={[
            { value: "RECEIVED", label: "Received" },
            { value: "LINKED", label: "Linked" },
            { value: "ARCHIVED", label: "Archived" },
          ]}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        />
      </FilterBar>

      {membershipError ? (
        <PageEmpty
          title="No branch assigned"
          description="Contact an administrator to get branch access."
        />
      ) : (
        <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
          <DataTable
            dataSource={rows}
            columns={columns}
            meta={meta}
            loading={isFetching}
            onChange={(p, l) => {
              setPage(p);
              setLimit(l);
            }}
            onRow={(row) => ({
              onClick: () => openDetail(row.id),
              style: { cursor: "pointer" },
            })}
          />
        </Card>
      )}
    </>
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Customer POs"
        subtitle="Customer purchase orders linked to quotations"
        roleTag="Sales"
        backPath={poHubPath}
        extra={
          <PageActionBar>
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate(`${customerPoBase}/new`)}
              >
                Add Customer PO
              </Button>
            )}
          </PageActionBar>
        }
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
