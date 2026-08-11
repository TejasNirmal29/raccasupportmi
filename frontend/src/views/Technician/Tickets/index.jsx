// src/views/Technician/Tickets/TicketList.jsx
import React, { useState, useMemo } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Tag,
  DatePicker,
  Tooltip,
  Select,
  Dropdown,
  Empty,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  ClearOutlined,
  SyncOutlined,
  ClockCircleOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FilterFilled,
  MoreOutlined,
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
import CloseTicketModal from "@components/CloseTicketModal";
import PartialDoneModal from "@components/PartialDoneModal";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { useListTicketsQuery } from "@redux/api/ticketApi";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "#701a40";

const STATUS_MAP = {
  PENDING: { color: "orange", text: "Pending", icon: <ClockCircleOutlined /> },
  PARTIAL_DONE: {
    color: "cyan",
    text: "Partial Done",
    icon: <SyncOutlined spin />,
  },
  DONE: { color: "green", text: "Done", icon: <CheckCircleOutlined /> },
};

const PRIORITY_MAP = {
  LOW: { color: "default" },
  NORMAL: { color: "blue" },
  HIGH: { color: "orange" },
  URGENT: { color: "red" },
};

const EllipsisText = ({ text, strong }) => (
  <Tooltip title={text}>
    <Text strong={strong} ellipsis style={{ display: "block", maxWidth: 160 }}>
      {text || "—"}
    </Text>
  </Tooltip>
);

export default function TechnicianTicketList() {
  const navigate = useNavigate();
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.TICKETS, "create");

  const [closeTarget, setCloseTarget] = useState(null);
  const [partialTarget, setPartialTarget] = useState(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [dateRange, setDateRange] = useState([]);
  const [statusFilter, setStatusFilter] = useState(undefined);
  const [priorityFilter, setPriorityFilter] = useState(undefined);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: statusFilter,
      priority: priorityFilter,
      fromDate: dateRange?.[0]
        ? dayjs(dateRange[0]).format("YYYY-MM-DD")
        : undefined,
      toDate: dateRange?.[1]
        ? dayjs(dateRange[1]).format("YYYY-MM-DD")
        : undefined,
      branchId: branchQueryParam,
    }),
    [
      page,
      limit,
      debouncedSearch,
      statusFilter,
      priorityFilter,
      dateRange,
      branchQueryParam,
    ],
  );

  const { data: response, isFetching, refetch } = useListTicketsQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const resetFilters = () => {
    setSearch("");
    setDateRange([]);
    setStatusFilter(undefined);
    setPriorityFilter(undefined);
    setPage(1);
  };

  const hasFilters =
    search || dateRange.length > 0 || statusFilter || priorityFilter;

  const getColumnFilterProps = (dataIndex, type, options = []) => ({
    filterIcon: (filtered) => (
      <FilterFilled style={{ color: filtered ? BRAND : "#bfbfbf" }} />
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
        style={{ boxShadow: "0 4px 12px rgba(0,0,0,0.15)", padding: 4 }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div style={{ marginBottom: 10 }}>
          {type === "date" ? (
            <RangePicker
              value={selectedKeys[0]}
              onChange={(val) => setSelectedKeys(val ? [val] : [])}
              style={{ width: 250 }}
            />
          ) : (
            <Select
              showSearch
              allowClear
              placeholder={`Select ${dataIndex}`}
              value={selectedKeys[0]}
              onChange={(val) => setSelectedKeys(val ? [val] : [])}
              style={{ width: 200 }}
              options={options}
            />
          )}
        </div>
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
            style={{ background: BRAND, borderRadius: 4 }}
            onClick={() => confirm()}
          >
            Apply
          </Button>
        </Flex>
      </Card>
    ),
  });

  const handleStop = (e, cb) => {
    e.stopPropagation();
    cb?.();
  };

  const columns = useMemo(
    () => [
      {
        title: "Ticket No",
        dataIndex: "ticketNo",
        width: 160,
        fixed: "left",
        render: (t) => (
          <Text strong style={{ color: BRAND, fontFamily: "monospace" }}>
            {t}
          </Text>
        ),
      },
      {
        title: "Date",
        dataIndex: "createdAt",
        width: 140,
        ...getColumnFilterProps("Date", "date"),
        filteredValue: dateRange.length ? [dateRange] : null,
        render: (d) => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {Helpers.formatDate(d)}
          </Text>
        ),
      },
      {
        title: "Customer",
        dataIndex: ["customer", "companyName"],
        width: 200,
        render: (t) => <EllipsisText text={t} strong />,
      },
      {
        title: "Category",
        dataIndex: "productCategoryId",
        width: 160,
        render: (_, row) => (
          <Tag
            color="purple"
            style={{ borderRadius: 12, padding: "2px 10px", fontWeight: 500 }}
          >
            {row.productCategory?.name || "—"}
          </Tag>
        ),
      },
      {
        title: "Job Type",
        dataIndex: "jobTypeId",
        width: 150,
        render: (_, row) => {
          const jt = row.jobType?.name ?? "—";
          const other =
            row.jobType?.isOther && row.otherJobType
              ? `: ${row.otherJobType}`
              : "";
          return (
            <Tag
              color="geekblue"
              style={{ borderRadius: 12, padding: "2px 10px" }}
            >
              {jt + other}
            </Tag>
          );
        },
      },
      {
        title: "Priority",
        dataIndex: "priority",
        width: 120,
        ...getColumnFilterProps("Priority", "select", [
          { label: "Low", value: "LOW" },
          { label: "Normal", value: "NORMAL" },
          { label: "High", value: "HIGH" },
          { label: "Urgent", value: "URGENT" },
        ]),
        filteredValue: priorityFilter ? [priorityFilter] : null,
        render: (p) => (
          <Tag
            color={PRIORITY_MAP[p]?.color ?? "default"}
            style={{ borderRadius: 12, padding: "2px 10px" }}
          >
            {p}
          </Tag>
        ),
      },
      {
        title: "Status",
        dataIndex: "status",
        width: 140,
        ...getColumnFilterProps("Status", "select", [
          { label: "Pending", value: "PENDING" },
          { label: "Partial Done", value: "PARTIAL_DONE" },
          { label: "Done", value: "DONE" },
        ]),
        filteredValue: statusFilter ? [statusFilter] : null,
        render: (s) => {
          const m = STATUS_MAP[s] ?? { color: "default", text: s };
          return (
            <Tag
              color={m.color}
              icon={m.icon}
              style={{ borderRadius: 12, padding: "2px 10px" }}
            >
              {m.text}
            </Tag>
          );
        },
      },
      {
        title: "Actions",
        align: "center",
        width: 80,
        fixed: "right",
        render: (_, row) => {
          const menuItems = [
            {
              key: "view",
              label: "View Ticket",
              icon: <EyeOutlined />,
              onClick: (e) =>
                handleStop(e.domEvent, () =>
                  navigate(`/technician/all-calls/${row.id}`),
                ),
            },
            ...(row.status !== "DONE"
              ? [
                  {
                    key: "partial",
                    label: "Mark Partial Done",
                    icon: <SyncOutlined />,
                    onClick: (e) =>
                      handleStop(e.domEvent, () => setPartialTarget(row)),
                  },
                  {
                    key: "close",
                    label: "Close Ticket",
                    danger: true,
                    icon: <CheckCircleOutlined />,
                    onClick: (e) =>
                      handleStop(e.domEvent, () => setCloseTarget(row)),
                  },
                ]
              : []),
            ...(row.customer?.gmapLink
              ? [
                  {
                    key: "navigate",
                    label: (
                      <a
                        href={row.customer.gmapLink}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Navigate
                      </a>
                    ),
                    icon: <EnvironmentOutlined />,
                  },
                ]
              : []),
          ];

          return (
            <Dropdown menu={{ items: menuItems }} trigger={["click"]}>
              <Button
                type="text"
                icon={<MoreOutlined />}
                aria-label="Ticket actions"
                title="Ticket actions"
                onClick={(e) => e.stopPropagation()}
              />
            </Dropdown>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate, statusFilter, priorityFilter, dateRange],
  );

  const handleTableChange = (pagination, filters, extra) => {
    setPage(pagination.current);
    setLimit(pagination.pageSize);

    // Mobile / paginate / sort: do not wipe column filters
    if (
      !filters ||
      typeof filters !== "object" ||
      extra?.action === "paginate" ||
      extra?.action === "sort"
    ) {
      return;
    }

    if (Object.prototype.hasOwnProperty.call(filters, "createdAt")) {
      setDateRange(filters.createdAt?.[0] || []);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "status")) {
      setStatusFilter(filters.status?.[0]);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "priority")) {
      setPriorityFilter(filters.priority?.[0]);
    }
    setPage(1);
  };

  return (
    <AppLayout>
      <PageShell
        title="All Tickets"
        subtitle="Review and update your assigned service tickets"
        backPath="/technician/home"
        extra={
          <PageActionBar>
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate("/technician/all-calls/add-call")}
              >
                New Ticket
              </Button>
            )}
          </PageActionBar>
        }
      >
        <FilterBar
          extra={
            hasFilters ? (
              <Button
                type="link"
                danger
                icon={<ClearOutlined />}
                onClick={resetFilters}
              >
                Clear All
              </Button>
            ) : null
          }
        >
          <Input
            placeholder="Search by ticket no, customer or serial..."
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 320, borderRadius: 8 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </FilterBar>

        {/* ── Table ─────────────────────────────────────────────────────────── */}
        {membershipError ? (
          <Card style={{ borderRadius: 12 }}>
            <Empty description="No branch assigned. Contact an admin." />
          </Card>
        ) : (
          <Card
            className="page-table-card"
            styles={{ body: { padding: 0 } }}
          >
            <DataTable
              rowKey="id"
              columns={columns}
              dataSource={response?.data?.data ?? []}
              loading={isFetching}
              meta={response?.data?.meta}
              onChange={(cp, ps, filters, _sorter, extra) =>
                handleTableChange({ current: cp, pageSize: ps }, filters, extra)
              }
              onRow={(record) => ({
                onClick: () => navigate(`/technician/all-calls/${record.id}`),
                style: { cursor: "pointer" },
              })}
            />
          </Card>
        )}

        {partialTarget && (
          <PartialDoneModal
            ticket={partialTarget}
            onClose={() => {
              setPartialTarget(null);
              refetch();
            }}
            role="TECHNICIAN"
          />
        )}
        {closeTarget && (
          <CloseTicketModal
            ticket={closeTarget}
            isAdmin={false}
            onClose={() => {
              setCloseTarget(null);
              refetch();
            }}
          />
        )}
      </PageShell>
    </AppLayout>
  );
}
