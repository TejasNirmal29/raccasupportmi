import React, { useMemo, useState } from "react";
import { Input, Button, Card, Flex, Select, Space, Tooltip } from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EyeOutlined,
  EditOutlined,
  CopyOutlined,
  ClearOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty } from "@components/PageStates";
import {
  useListPurchaseOrdersQuery,
  useDuplicatePurchaseOrderMutation,
} from "@redux/api/purchaseOrderApi";
import { useBranch } from "@contexts/BranchContext";
import {
  PO_STATUS_COLORS,
  PO_STATUS_OPTIONS,
  formatPoCurrency,
  formatPoDate,
  isPoEditable,
} from "../purchaseOrderUtils";
import PurchaseOrderExportButtons from "../PurchaseOrderExportButtons";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { purchaseOrderBasePath } from "@helpers/portalPaths";

const BRAND = "#701a40";

export default function PurchaseOrderList({ embedded = false }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = purchaseOrderBasePath(pathname);
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.PURCHASE_ORDERS, "create");
  const canEdit = can(MODULE.PURCHASE_ORDERS, "edit");
  const notify = useNotifier();
  const [duplicatePurchaseOrder, { isLoading: isDuplicating }] =
    useDuplicatePurchaseOrderMutation();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [status, setStatus] = useState(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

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

  const { data: response, isFetching } = useListPurchaseOrdersQuery(params, {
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

  const handleDuplicate = async (id) => {
    try {
      const response = await duplicatePurchaseOrder(id).unwrap();
      const duplicateId = response?.data?.id;
      if (!duplicateId) throw new Error("The new draft could not be opened.");
      notify("success", {
        message: "Purchase order duplicated as a draft",
        description: "Review the new PO before submitting it.",
      });
      navigate(`${base}/${duplicateId}/edit`);
    } catch (error) {
      notify("error", {
        message: "Could not duplicate purchase order",
        description: Helpers.errorHandler(error),
      });
    }
  };

  const columns = [
    {
      title: "PO No",
      dataIndex: "poNo",
      key: "poNo",
      width: 140,
      render: (v) => v || "—",
    },
    {
      title: "Vendor",
      key: "vendor",
      render: (_, row) => row.vendor?.name || "—",
    },
    {
      title: "Branch",
      key: "branch",
      width: 140,
      render: (_, row) => row.branch?.name || "—",
    },
    {
      title: "Issue Date",
      dataIndex: "issueDate",
      key: "issueDate",
      width: 120,
      render: formatPoDate,
    },
    {
      title: "Valid Until",
      dataIndex: "validUntil",
      key: "validUntil",
      width: 120,
      render: formatPoDate,
    },
    {
      title: "Grand Total",
      dataIndex: "grandTotal",
      key: "grandTotal",
      width: 140,
      render: formatPoCurrency,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (s) => <StatusTag status={s} colors={PO_STATUS_COLORS} />,
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 290,
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space size="small">
          <PurchaseOrderExportButtons
            poId={row.id}
            poNo={row.poNo}
            vendorName={row.vendor?.name}
            issueDate={row.issueDate}
            size="small"
            showLabel={false}
          />
          <Tooltip title="View">
            <Button
              size="small"
              icon={<EyeOutlined />}
              aria-label="View purchase order"
              onClick={() => navigate(`${base}/${row.id}`)}
            >
              View
            </Button>
          </Tooltip>
          {isPoEditable(row.status) && (
            <Tooltip title="Edit">
              <Button
                size="small"
                icon={<EditOutlined />}
                aria-label="Edit purchase order"
                onClick={() =>
                  navigate(`${base}/${row.id}/edit`)
                }
              >
                Edit
              </Button>
            </Tooltip>
          )}
          {canCreate && (
            <Tooltip title="Duplicate as a new draft">
              <Button
                size="small"
                icon={<CopyOutlined />}
                aria-label="Duplicate purchase order as a draft"
                loading={isDuplicating}
                onClick={() => handleDuplicate(row.id)}
              >
                Duplicate
              </Button>
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const body = (
    <Flex vertical gap="middle">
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
          placeholder="Search PO number or vendor…"
          prefix={<SearchOutlined />}
          allowClear
          style={{ width: 300 }}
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
          options={PO_STATUS_OPTIONS}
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
            onRow={(record) => ({
              onClick: () =>
                navigate(`${base}/${record.id}`),
              style: { cursor: "pointer" },
            })}
          />
        </Card>
      )}
    </Flex>
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Vendor Purchase Orders"
        subtitle="Raise and track purchase orders to vendors"
        roleTag="Purchasing"
        backPath={`${base}?tab=vendor`}
        extra={
          <PageActionBar>
            {canEdit && (
              <Button
                icon={<SettingOutlined />}
                style={{ borderRadius: 8 }}
                onClick={() => navigate(`${base}/settings`)}
              >
                Terms Settings
              </Button>
            )}
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate(`${base}/new`)}
              >
                Add Vendor PO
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
