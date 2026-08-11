import React, { useState, useMemo, Suspense } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Tag,
  DatePicker,
  Tooltip,
  Spin,
  Select,
  Dropdown,
  Menu,
  Empty,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  UserAddOutlined,
  CheckCircleOutlined,
  ClearOutlined,
  SyncOutlined,
  ClockCircleOutlined,
  EditOutlined,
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
import TicketsExportButton from "./ExportButton";
import { useListTicketsQuery } from "@redux/api/ticketApi";
import {
  useGetProductCategoryOptionsQuery,
  useGetJobTypeOptionsQuery,
} from "@redux/api/serviceApi";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import CloseTicketModal from "@components/CloseTicketModal";
import PartialDoneModal from "@components/PartialDoneModal";

const AssignTechnicianModal = React.lazy(
  () => import("./AssignTechnicianModal"),
);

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

const WARRANTY_MAP = {
  NOT_LINKED: { color: "default", text: "None" },
  LINKED_IN_WARRANTY: { color: "green", text: "In Warranty" },
  LINKED_EXPIRED: { color: "orange", text: "Expired" },
  LINKED_MANUAL: { color: "purple", text: "Manual" },
};

const EllipsisText = ({ text, strong }) => (
  <Tooltip title={text}>
    <Text strong={strong} ellipsis style={{ display: "block", maxWidth: 160 }}>
      {text || "—"}
    </Text>
  </Tooltip>
);

export default function AdminTicketList() {
  const navigate = useNavigate();
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.TICKETS, "create");

  // Modal Targets
  const [assignTarget, setAssignTarget] = useState(null);
  const [closeTarget, setCloseTarget] = useState(null);
  const [partialTarget, setPartialTarget] = useState(null);

  // Filter States
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [dateRange, setDateRange] = useState([]); // Array of Dayjs
  const [statusFilter, setStatusFilter] = useState(undefined);
  const [priorityFilter, setPriorityFilter] = useState(undefined);
  const [categoryFilter, setCategoryFilter] = useState(undefined);
  const [jobTypeFilter, setJobTypeFilter] = useState(undefined);

  // Fetch Options
  const { data: categoryRes } = useGetProductCategoryOptionsQuery();
  const { data: jobTypeRes } = useGetJobTypeOptionsQuery();

  const categoryOptions = useMemo(
    () =>
      (categoryRes?.data ?? []).map((c) => ({ label: c.name, value: c.id })),
    [categoryRes],
  );
  const jobTypeOptions = useMemo(
    () => (jobTypeRes?.data ?? []).map((j) => ({ label: j.name, value: j.id })),
    [jobTypeRes],
  );

  // Transform states into DTO format
  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: statusFilter,
      priority: priorityFilter,
      productCategoryId: categoryFilter,
      jobTypeId: jobTypeFilter,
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
      categoryFilter,
      jobTypeFilter,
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
    setCategoryFilter(undefined);
    setJobTypeFilter(undefined);
    setPage(1);
  };

  const hasFilters =
    search ||
    dateRange.length > 0 ||
    statusFilter ||
    priorityFilter ||
    categoryFilter ||
    jobTypeFilter;

  // ── Column Filter UI ──────────────────────────────────────────────────────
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
        width: 200,
        dataIndex: ["customer", "companyName"],
        render: (t) => <EllipsisText text={t} strong />,
      },

      {
        title: "Category",
        dataIndex: "productCategoryId",
        width: 150,
        ...getColumnFilterProps("Category", "select", categoryOptions),
        filteredValue: categoryFilter ? [categoryFilter] : null,
        render: (_, row) => (
          <Tag color="purple" style={{ borderRadius: 12, padding: "2px 10px" }}>
            {row.productCategory?.name || "—"}
          </Tag>
        ),
      },

      {
        title: "Job Type",
        dataIndex: "jobTypeId",
        width: 150,
        ...getColumnFilterProps("Job Type", "select", jobTypeOptions),
        filteredValue: jobTypeFilter ? [jobTypeFilter] : null,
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
        width: 120,
        render: (_, row) => {
          const menuItems = [
            {
              key: "view",
              label: "View Ticket",
              icon: <EyeOutlined />,
              onClick: (e) =>
                handleStop(e.domEvent, () =>
                  navigate(`/super-admin/all-calls/${row.id}`),
                ),
            },

            ...(row.status !== "DONE"
              ? [
                  {
                    key: "edit",
                    label: "Edit",
                    icon: <EditOutlined />,
                    onClick: (e) =>
                      handleStop(e.domEvent, () =>
                        navigate(`/super-admin/all-calls/${row.id}/edit`),
                      ),
                  },
                  {
                    key: "partial",
                    label: "Mark Partial",
                    icon: <SyncOutlined />,
                    onClick: (e) =>
                      handleStop(e.domEvent, () => setPartialTarget(row)),
                  },
                  {
                    key: "assign",
                    label: "Assign Technician",
                    icon: <UserAddOutlined />,
                    onClick: (e) =>
                      handleStop(e.domEvent, () => setAssignTarget(row)),
                  },
                  {
                    key: "close",
                    label: "Force Close",
                    danger: true,
                    icon: <CheckCircleOutlined />,
                    onClick: (e) =>
                      handleStop(e.domEvent, () => setCloseTarget(row)),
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
    [
      navigate,
      categoryOptions,
      jobTypeOptions,
      statusFilter,
      priorityFilter,
      categoryFilter,
      jobTypeFilter,
      dateRange,
    ],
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
    if (Object.prototype.hasOwnProperty.call(filters, "productCategoryId")) {
      setCategoryFilter(filters.productCategoryId?.[0]);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "jobTypeId")) {
      setJobTypeFilter(filters.jobTypeId?.[0]);
    }
    setPage(1);
  };

  return (
    <AppLayout>
      <PageShell
        title="All Tickets"
        subtitle="Manage and track all service requests"
        backPath="/super-admin/home"
        extra={
          <PageActionBar>
            <TicketsExportButton filters={params} />
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate("/super-admin/all-calls/add-call")}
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
                onClick: () => navigate(`/super-admin/all-calls/${record.id}`),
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
            role="SUPER_ADMIN"
          />
        )}
        {closeTarget && (
          <CloseTicketModal
            ticket={closeTarget}
            isAdmin
            onClose={() => {
              setCloseTarget(null);
              refetch();
            }}
          />
        )}
        <Suspense fallback={<Spin fullscreen />}>
          {assignTarget && (
            <AssignTechnicianModal
              ticket={assignTarget}
              onClose={() => {
                setAssignTarget(null);
                refetch();
              }}
            />
          )}
        </Suspense>
      </PageShell>
    </AppLayout>
  );
}
