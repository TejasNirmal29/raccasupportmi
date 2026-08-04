// src/views/Technician/Expenses/ExpenseList.jsx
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
  ClearOutlined,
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
import { useListMyExpensesQuery } from "@redux/api/expenseApi";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "#0f766e";

const CATEGORY_MAP = {
  LOGISTICS: { label: "Logistics", color: "geekblue" },
  STATIONARY: { label: "Office Stationary", color: "purple" },
  TRAVEL: { label: "Travel", color: "cyan" },
  FOOD: { label: "Food / Meals", color: "orange" },
  STAY: { label: "Stay", color: "gold" },
  OTHER: { label: "Other", color: "default" },
};

const STATUS_MAP = {
  PENDING: { color: "orange", label: "Pending" },
  APPROVED: { color: "green", label: "Approved" },
  REJECTED: { color: "red", label: "Rejected" },
};

// Inline column filter dropdown — mirrors TicketList pattern exactly
function ColumnFilterDropdown({
  type,
  options,
  selectedKeys,
  setSelectedKeys,
  confirm,
  clearFilters,
}) {
  return (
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
            clearFilters?.();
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
  );
}

function colFilter(type, options = []) {
  return {
    filterIcon: (filtered) => (
      <FilterFilled style={{ color: filtered ? BRAND : "#bfbfbf" }} />
    ),
    filterDropdown: (props) => (
      <ColumnFilterDropdown type={type} options={options} {...props} />
    ),
  };
}

export default function TechnicianExpenseList() {
  const navigate = useNavigate();
  const { branchQueryParam, membershipError } = useBranch();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [dateRange, setDateRange] = useState([]);
  const [statusFilter, setStatus] = useState(undefined);
  const [categoryFilter, setCategory] = useState(undefined);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: statusFilter,
      category: categoryFilter,
      dateFrom: dateRange?.[0]
        ? dayjs(dateRange[0]).format("YYYY-MM-DD")
        : undefined,
      dateTo: dateRange?.[1]
        ? dayjs(dateRange[1]).format("YYYY-MM-DD")
        : undefined,
      branchId: branchQueryParam,
    }),
    [
      page,
      limit,
      debouncedSearch,
      statusFilter,
      categoryFilter,
      dateRange,
      branchQueryParam,
    ],
  );

  const { data: response, isFetching } = useListMyExpensesQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const resetFilters = () => {
    setSearch("");
    setDateRange([]);
    setStatus(undefined);
    setCategory(undefined);
    setPage(1);
  };
  const hasFilters =
    search || dateRange.length || statusFilter || categoryFilter;

  const columns = useMemo(
    () => [
      {
        title: "Date Spent",
        dataIndex: "spentAt",
        width: 130,
        ...colFilter("date"),
        filteredValue: dateRange.length ? [dateRange] : null,
        onFilter: () => true, // filtering is server-side; always pass
        render: (d) => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {d
              ? new Date(d).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "—"}
          </Text>
        ),
      },
      {
        title: "Category",
        dataIndex: "category",
        width: 165,
        ...colFilter(
          "select",
          Object.entries(CATEGORY_MAP).map(([v, { label }]) => ({
            label,
            value: v,
          })),
        ),
        filteredValue: categoryFilter ? [categoryFilter] : null,
        onFilter: () => true,
        render: (cat, row) => {
          const m = CATEGORY_MAP[cat] ?? { label: cat, color: "default" };
          return (
            <div>
              <Tag
                color={m.color}
                style={{
                  borderRadius: 12,
                  padding: "2px 10px",
                  fontWeight: 500,
                }}
              >
                {m.label}
              </Tag>
              {row.otherCategory && (
                <Text
                  type="secondary"
                  style={{ fontSize: 11, display: "block", marginTop: 2 }}
                >
                  {row.otherCategory}
                </Text>
              )}
            </div>
          );
        },
      },
      {
        title: "Amount",
        dataIndex: "amount",
        width: 120,
        render: (amt) => (
          <Text strong style={{ color: "#111827" }}>
            ₹{Number(amt).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </Text>
        ),
      },
      {
        title: "Approval From",
        dataIndex: "approvalTakenFromType",
        width: 175,
        render: (type, row) => {
          const name =
            type === "ADMIN"
              ? (row.approvalTakenFrom?.name ?? "Admin")
              : (row.approvalTakenFromName ?? "—");
          return (
            <div>
              <Text style={{ fontSize: 12, display: "block", marginTop: 2 }}>
                {name}
              </Text>
            </div>
          );
        },
      },
      {
        title: "Status",
        dataIndex: "status",
        width: 120,
        ...colFilter("select", [
          { label: "Pending", value: "PENDING" },
          { label: "Approved", value: "APPROVED" },
          { label: "Rejected", value: "REJECTED" },
        ]),
        filteredValue: statusFilter ? [statusFilter] : null,
        onFilter: () => true,
        render: (s) => {
          const m = STATUS_MAP[s] ?? { color: "default", label: s };
          return (
            <Tag
              color={m.color}
              style={{ borderRadius: 12, padding: "2px 10px" }}
            >
              {m.label}
            </Tag>
          );
        },
      },
      {
        title: "Submitted",
        dataIndex: "createdAt",
        width: 130,
        render: (d) => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {Helpers.formatDate(d)}
          </Text>
        ),
      },
      {
        title: "Actions",
        align: "center",
        width: 80,
        fixed: "right",
        render: (_, row) => (
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "view",
                  label: "View Expense",
                  icon: <EyeOutlined />,
                  onClick: ({ domEvent }) => {
                    domEvent.stopPropagation();
                    navigate(`/technician/expenses/${row.id}`);
                  },
                },
              ],
            }}
          >
            <Button
              type="text"
              icon={<MoreOutlined />}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        ),
      },
    ],
    [navigate, statusFilter, categoryFilter, dateRange],
  );

  // DataTable calls onChange(currentPage, pageSize, filters)
  const handleTableChange = (currentPage, pageSize, filters) => {
    setPage(currentPage);
    setLimit(pageSize);
    // Column filter state drives server params — read from inline filter
    if (filters?.spentAt) setDateRange(filters.spentAt[0] || []);
    else setDateRange([]);
    setStatus(filters?.status?.[0]);
    setCategory(filters?.category?.[0]);
  };

  return (
    <AppLayout>
      <PageShell
        title="Expenses"
        subtitle="Track and manage your submitted expense reports"
        backPath="/technician/home"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={{ background: BRAND, borderRadius: 8 }}
            onClick={() => navigate("/technician/expenses/create")}
          >
            New Expense
          </Button>
        }
      >
        {/* Filter bar */}
        <Card style={{ marginBottom: 14, borderRadius: 12 }}>
          <Flex justify="space-between" align="center">
            <Input
              placeholder="Search by category, approver…"
              prefix={<SearchOutlined />}
              allowClear
              style={{ width: 320, borderRadius: 8 }}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            {hasFilters && (
              <Button
                type="link"
                danger
                icon={<ClearOutlined />}
                onClick={resetFilters}
              >
                Clear All
              </Button>
            )}
          </Flex>
        </Card>

        {/* Table */}
        {membershipError ? (
          <Card style={{ borderRadius: 12 }}>
            <Empty description="No branch assigned. Contact an admin." />
          </Card>
        ) : (
          <Card
            styles={{ body: { padding: 0 } }}
            style={{ borderRadius: 12, overflow: "hidden" }}
          >
            <DataTable
              rowKey="id"
              columns={columns}
              dataSource={response?.data?.data ?? []}
              loading={isFetching}
              meta={response?.data?.meta}
              onChange={handleTableChange}
              onRow={(record) => ({
                onClick: () => navigate(`/technician/expenses/${record.id}`),
                style: { cursor: "pointer" },
              })}
            />
          </Card>
        )}
      </PageShell>
    </AppLayout>
  );
}
