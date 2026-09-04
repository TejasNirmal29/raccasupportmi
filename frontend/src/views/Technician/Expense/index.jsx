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
  Checkbox,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  ClearOutlined,
  FilterFilled,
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
import { PageEmpty } from "@components/PageStates";
import { useListMyExpensesQuery } from "@redux/api/expenseApi";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  EXPENSE_STATUS_FILTER_OPTIONS,
  ExpenseStatusTag,
} from "@constants/expenseWorkflow";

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
  const { can } = useModulePermission();
  const canCreate = can(MODULE.EXPENSES, "create");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [dateRange, setDateRange] = useState([]);
  const [statusFilter, setStatus] = useState(undefined);
  const [categoryFilter, setCategory] = useState(undefined);
  const [pendingMyAction, setPendingMyAction] = useState(false);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: statusFilter || undefined,
      category: categoryFilter || undefined,
      dateFrom: dateRange?.[0]
        ? dayjs(dateRange[0]).startOf("day").toISOString()
        : undefined,
      dateTo: dateRange?.[1]
        ? dayjs(dateRange[1]).endOf("day").toISOString()
        : undefined,
      pendingMyAction: pendingMyAction || undefined,
    }),
    [
      page,
      limit,
      debouncedSearch,
      statusFilter,
      categoryFilter,
      dateRange,
      pendingMyAction,
    ],
  );

  const { data: response, isFetching } = useListMyExpensesQuery(params);

  const resetFilters = () => {
    setSearch("");
    setDateRange([]);
    setStatus(undefined);
    setCategory(undefined);
    setPendingMyAction(false);
    setPage(1);
  };
  const hasFilters =
    search ||
    dateRange.length ||
    statusFilter ||
    categoryFilter ||
    pendingMyAction;

  const rows = response?.data?.data ?? [];
  const emptyUnfiltered =
    !isFetching && !hasFilters && rows.length === 0;
  const emptyFiltered =
    !isFetching && hasFilters && rows.length === 0;

  const columns = useMemo(
    () => [
      {
        title: "Expense No",
        dataIndex: "expenseNo",
        width: 120,
        render: (v) => v || "—",
      },
      {
        title: "Date Spent",
        dataIndex: "spentAt",
        width: 130,
        ...colFilter("date"),
        filteredValue: dateRange.length ? [dateRange] : null,
        onFilter: () => true,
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
        title: "With",
        key: "assignee",
        width: 160,
        render: (_, row) =>
          row.assigneeUser?.name ||
          row.assigneeTech?.fullName ||
          "—",
      },
      {
        title: "Status",
        dataIndex: "status",
        width: 180,
        ...colFilter("select", EXPENSE_STATUS_FILTER_OPTIONS),
        filteredValue: statusFilter ? [statusFilter] : null,
        onFilter: () => true,
        render: (s) => <ExpenseStatusTag status={s} />,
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
          <Tooltip title="View">
            <Button
              type="text"
              shape="circle"
              icon={<EyeOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/technician/expenses/${row.id}`);
              }}
            />
          </Tooltip>
        ),
      },
    ],
    [navigate, statusFilter, categoryFilter, dateRange],
  );

  const handleTableChange = (
    currentPage,
    pageSize,
    filters,
    _sorter,
    extra,
  ) => {
    setLimit(pageSize);

    // Mobile pagination: onChange(page, pageSize) with no filters object
    if (filters == null || typeof filters !== "object") {
      setPage(currentPage);
      return;
    }

    // Paginate/sort must not reset page or clear column filters
    if (extra?.action === "paginate" || extra?.action === "sort") {
      setPage(currentPage);
      return;
    }

    if (Object.prototype.hasOwnProperty.call(filters, "spentAt")) {
      setDateRange(filters.spentAt?.[0] || []);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "status")) {
      setStatus(filters.status?.[0] || undefined);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "category")) {
      setCategory(filters.category?.[0] || undefined);
    }
    setPage(1);
  };

  return (
    <AppLayout>
      <PageShell
        title="Expenses"
        subtitle="Claims you submitted or that were forwarded to you"
        backPath="/technician/home"
        extra={
          canCreate ? (
            <PageActionBar>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate("/technician/expenses/create")}
              >
                New Expense
              </Button>
            </PageActionBar>
          ) : null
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
            placeholder="Search EXP-…, description, PO, assignee…"
            prefix={<SearchOutlined />}
            allowClear
            style={{ minWidth: 220, flex: "1 1 240px", maxWidth: 360, borderRadius: 8 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Status"
            style={{ width: 200 }}
            value={statusFilter || undefined}
            onChange={(v) => {
              setStatus(v || undefined);
              setPage(1);
            }}
            options={EXPENSE_STATUS_FILTER_OPTIONS}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Category"
            style={{ width: 180 }}
            value={categoryFilter || undefined}
            onChange={(v) => {
              setCategory(v || undefined);
              setPage(1);
            }}
            options={Object.entries(CATEGORY_MAP).map(([value, { label }]) => ({
              label,
              value,
            }))}
          />
          <RangePicker
            value={dateRange?.length ? dateRange : null}
            onChange={(val) => {
              setDateRange(val || []);
              setPage(1);
            }}
            style={{ borderRadius: 8 }}
          />
          <Checkbox
            checked={pendingMyAction}
            onChange={(e) => {
              setPendingMyAction(e.target.checked);
              setPage(1);
            }}
          >
            Pending my action
          </Checkbox>
        </FilterBar>

        {emptyUnfiltered ? (
          <PageEmpty
            title="No expenses yet"
            description="Submit an expense to track approval status here."
            actionLabel={canCreate ? "New Expense" : undefined}
            onAction={
              canCreate
                ? () => navigate("/technician/expenses/create")
                : undefined
            }
          />
        ) : emptyFiltered ? (
          <PageEmpty
            title="No matching expenses"
            description="Try clearing filters or adjusting your search."
            actionLabel="Reset filters"
            onAction={resetFilters}
          />
        ) : (
          <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
            <DataTable
              rowKey="id"
              columns={columns}
              dataSource={rows}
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
