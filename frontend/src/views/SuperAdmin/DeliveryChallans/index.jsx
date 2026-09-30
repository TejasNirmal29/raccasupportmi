import React, { useMemo, useState } from "react";
import { Input, Button, Card, Flex, Select, Space, Tooltip, Typography } from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EyeOutlined,
  EditOutlined,
  ClearOutlined,
  SettingOutlined,
  GlobalOutlined,
} from "@ant-design/icons";
import { useLocation, useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty } from "@components/PageStates";
import { useListDeliveryChallansQuery } from "@redux/api/deliveryChallanApi";
import { useBranch } from "@contexts/BranchContext";
import {
  DC_STATUS_COLORS,
  DC_STATUS_LABELS,
  DC_STATUS_OPTIONS,
  formatDcDate,
  formatDcBranchLabel,
  isDcEditable,
  getDcDisplayStatus,
  getDcStatusHint,
} from "./deliveryChallanUtils";
import { deliveryChallanBasePath, deliveryChallanHomePath } from "./deliveryChallanPaths";
import DeliveryChallanExportButtons from "./DeliveryChallanExportButtons";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const BRAND = "#701a40";
const { Text } = Typography;

export default function DeliveryChallanList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = deliveryChallanBasePath(pathname);
  const isTechnicianPortal = pathname.startsWith("/technician");
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.DELIVERY_CHALLANS, "create");
  const canViewSettings =
    !isTechnicianPortal && can(MODULE.DELIVERY_CHALLANS, "view");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [status, setStatus] = useState(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [podReminder, setPodReminder] = useState(false);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status,
      branchId: branchQueryParam,
      podReminder: podReminder || undefined,
    }),
    [page, limit, debouncedSearch, status, branchQueryParam, podReminder],
  );

  const { data: response, isFetching } = useListDeliveryChallansQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;
  const hasFilters = Boolean(search || status || podReminder);

  const handleReset = () => {
    setSearch("");
    setStatus(undefined);
    setPage(1);
    setPodReminder(false);
  };

  const columns = [
    {
      title: "DC No",
      dataIndex: "dcNo",
      key: "dcNo",
      width: 160,
      render: (v, row) => (
        <div>
          <Text strong>{v || "—"}</Text>
          <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
            {formatDcBranchLabel(row.branch)}
          </Text>
        </div>
      ),
    },
    {
      title: "Customer",
      key: "customer",
      render: (_, row) => row.customer?.companyName || "—",
    },
    {
      title: "PO No",
      dataIndex: "customerPoNumber",
      key: "customerPoNumber",
      width: 140,
      render: (v) => v || "—",
    },
    {
      title: "Date",
      dataIndex: "challanDate",
      key: "challanDate",
      width: 120,
      render: formatDcDate,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 180,
      render: (s, row) => {
        const displayStatus = getDcDisplayStatus(row) || s;
        return (
          <Space direction="vertical" size={3} align="start">
            <StatusTag
              status={displayStatus}
              label={DC_STATUS_LABELS[displayStatus] || displayStatus}
              colors={DC_STATUS_COLORS}
            />
            <Text type="secondary" style={{ fontSize: 12, lineHeight: 1.25 }}>
              {getDcStatusHint(row)}
            </Text>
          </Space>
        );
      },
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 280,
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space size="small">
          <DeliveryChallanExportButtons
            dcId={row.id}
            dcNo={row.dcNo}
            customerName={row.customer?.companyName}
            challanDate={row.challanDate}
            size="small"
            showLabel={false}
          />
          {row.trackingLink && (
            <Tooltip title="Open shipment tracking">
              <Button
                size="small"
                icon={<GlobalOutlined />}
                href={row.trackingLink}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Track shipment for ${row.dcNo}`}
              >
                Track
              </Button>
            </Tooltip>
          )}
          <Tooltip title="View">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() =>
                navigate(`${base}/${row.id}`)
              }
            >
              View
            </Button>
          </Tooltip>
          {isDcEditable(row.status) && can(MODULE.DELIVERY_CHALLANS, "edit") && (
            <Tooltip title="Edit">
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() =>
                  navigate(`${base}/${row.id}/edit`)
                }
              >
                Edit
              </Button>
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Delivery Challans"
        subtitle="Dispatch goods with serials, remarks, and a printable challan"
        backPath={deliveryChallanHomePath(pathname)}
        extra={
          <PageActionBar>
            {canViewSettings && (
              <Button
                icon={<SettingOutlined />}
                onClick={() =>
                  navigate(`${base}/settings`)
                }
              >
                Settings
              </Button>
            )}
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate(`${base}/new`)}
              >
                New Delivery Challan
              </Button>
            )}
          </PageActionBar>
        }
      >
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
              placeholder="Search DC no, customer, product, serial…"
              prefix={<SearchOutlined />}
              allowClear
              style={{ width: "min(360px, 100%)", flex: "1 1 260px", maxWidth: 360 }}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <Button
              type={podReminder ? "primary" : "default"}
              aria-pressed={podReminder}
              onClick={() => { setPodReminder((value) => !value); setPage(1); }}
            >
              {podReminder ? "Showing POD reminders" : "Collect POD reminders"}
            </Button>
            <Select
              allowClear
              placeholder="Status"
              aria-label="Filter by status"
              style={{ width: "min(180px, 100%)", flex: "0 1 180px" }}
              options={DC_STATUS_OPTIONS}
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
                  onClick: () => navigate(`${base}/${record.id}`),
                  style: { cursor: "pointer" },
                })}
              />
            </Card>
          )}
        </Flex>
      </PageShell>
    </AppLayout>
  );
}
