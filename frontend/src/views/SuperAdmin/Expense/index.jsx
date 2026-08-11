// src/views/SuperAdmin/Expenses/AdminExpenseList.jsx
import React, { useState, useMemo } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Tag,
  DatePicker,
  Select,
  Space,
  Tooltip,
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
import ExpenseExportButton from "./ExportButton";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import { PageEmpty } from "@components/PageStates";
import { useListAllExpensesQuery } from "@redux/api/expenseApi";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  EXPENSE_STATUS_FILTER_OPTIONS,
  ExpenseStatusTag,
} from "@constants/expenseWorkflow";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "#1a3a70";

const CATEGORY_MAP = {
  LOGISTICS: { label: "Logistics", color: "geekblue" },
  STATIONARY: { label: "Office Stationary", color: "purple" },
  TRAVEL: { label: "Travel", color: "cyan" },
  FOOD: { label: "Food / Meals", color: "orange" },
  STAY: { label: "Stay", color: "gold" },
  OTHER: { label: "Other", color: "default" },
};

// Reusable column filter dropdown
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

export default function AdminExpenseList() {
  const navigate = useNavigate();
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.EXPENSES, "create");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [dateRange, setDateRange] = useState([]);
  const [statusFilter, setStatus] = useState(undefined);
  const [categoryFilter, setCategory] = useState(undefined);
  const [submitterFilter, setSubmitter] = useState(undefined);
  const [pendingMyAction, setPendingMyAction] = useState(false);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: statusFilter || undefined,
      category: categoryFilter,
      submitterType: submitterFilter,
      dateFrom: dateRange?.[0]
        ? dayjs(dateRange[0]).startOf("day").toISOString()
        : undefined,
      dateTo: dateRange?.[1]
        ? dayjs(dateRange[1]).endOf("day").toISOString()
        : undefined,
      branchId: branchQueryParam,
      pendingMyAction: pendingMyAction || undefined,
    }),
    [
      page,
      limit,
      debouncedSearch,
      statusFilter,
      categoryFilter,
      submitterFilter,
      dateRange,
      branchQueryParam,
      pendingMyAction,
    ],
  );

  const exportFilters = {
    search: debouncedSearch || undefined,
    status: statusFilter || undefined,
    category: categoryFilter,
    submitterType: submitterFilter,
    dateFrom: dateRange?.[0]
      ? dayjs(dateRange[0]).startOf("day").toISOString()
      : undefined,
    dateTo: dateRange?.[1]
      ? dayjs(dateRange[1]).endOf("day").toISOString()
      : undefined,
    branchId: branchQueryParam,
    pendingMyAction: pendingMyAction || undefined,
  };

  const { data: response, isFetching } = useListAllExpensesQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const resetFilters = () => {
    setSearch("");
    setDateRange([]);
    setStatus(undefined);
    setCategory(undefined);
    setSubmitter(undefined);
    setPendingMyAction(false);
    setPage(1);
  };
  const hasFilters =
    search ||
    dateRange.length ||
    statusFilter ||
    categoryFilter ||
    submitterFilter ||
    pendingMyAction;

  const rows = response?.data?.data ?? [];
  const branchPending = branchQueryParam === undefined && !membershipError;
  const emptyUnfiltered =
    !branchPending &&
    !isFetching &&
    !hasFilters &&
    rows.length === 0 &&
    !membershipError;
  const emptyFiltered =
    !branchPending &&
    !isFetching &&
    hasFilters &&
    rows.length === 0 &&
    !membershipError;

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
        width: 120,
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
        title: "Submitted By",
        dataIndex: "submittedByActorName",
        width: 160,
        render: (name, row) => (
          <div>
            <Text strong style={{ fontSize: 13 }}>
              {name || "—"}
            </Text>
            <Tag
              style={{
                borderRadius: 20,
                fontSize: 10,
                display: "block",
                marginTop: 2,
                width: "fit-content",
              }}
            >
              {row.submittedByActorType === "TECHNICIAN"
                ? "Technician"
                : "Admin"}
            </Tag>
          </div>
        ),
      },
      {
        title: "Category",
        dataIndex: "category",
        width: 155,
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
        title: "Txn / Ref",
        dataIndex: "paymentRef",
        width: 140,
        render: (v) => v || "—",
      },
      {
        title: "Approval From",
        dataIndex: "approvalTakenFromType",
        width: 160,
        render: (type, row) => {
          const name =
            type === "ADMIN"
              ? (row.approvalTakenFrom?.name ?? "Admin")
              : (row.approvalTakenFromName ?? "—");
          return (
            <div>
              <Tag
                color={type === "ADMIN" ? "blue" : "orange"}
                style={{ borderRadius: 12, fontSize: 10, padding: "1px 8px" }}
              >
                {type}
              </Tag>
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
        width: 180,
        ...colFilter("select", EXPENSE_STATUS_FILTER_OPTIONS),
        filteredValue: statusFilter ? [statusFilter] : null,
        onFilter: () => true,
        render: (s) => <ExpenseStatusTag status={s} />,
      },
      {
        title: "Actions",
        align: "center",
        width: 80,
        fixed: "right",
        render: (_, row) => (
          <Space size="middle" onClick={(e) => e.stopPropagation()}>
            <Tooltip title="View">
              <Button
                type="text"
                shape="circle"
                icon={<EyeOutlined />}
                onClick={() => navigate(`/super-admin/expenses/${row.id}`)}
              />
            </Tooltip>
          </Space>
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
        title="Expense Reports"
        subtitle="Assignee chain → System Admin final approve → Pay / Close"
        backPath="/super-admin/home"
        extra={
          <PageActionBar>
            <ExpenseExportButton filters={exportFilters} />
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate("/super-admin/expenses/create")}
              >
                New Expense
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
            placeholder="Search EXP-…, txn ID, name, description…"
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 300, borderRadius: 8 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            allowClear
            placeholder="Status"
            style={{ width: 200 }}
            value={statusFilter}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={EXPENSE_STATUS_FILTER_OPTIONS}
          />
          <Select
            allowClear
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
          <Select
            allowClear
            placeholder="Submitter type"
            style={{ width: 155 }}
            value={submitterFilter}
            onChange={(v) => {
              setSubmitter(v);
              setPage(1);
            }}
            options={[
              { label: "Admin", value: "USER" },
              { label: "Technician", value: "TECHNICIAN" },
            ]}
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
          <Text type="secondary" style={{ fontSize: 12 }}>
            Waiting on you
          </Text>
        </FilterBar>

        {membershipError ? (
          <PageEmpty
            title="No branch assigned"
            description="Contact an administrator to get branch access."
          />
        ) : emptyUnfiltered ? (
          <PageEmpty
            title="No expenses yet"
            description="Submitted expenses will appear here."
            actionLabel={canCreate ? "New Expense" : undefined}
            onAction={
              canCreate
                ? () => navigate("/super-admin/expenses/create")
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
              loading={isFetching || branchQueryParam === undefined}
              meta={response?.data?.meta}
              onChange={handleTableChange}
              onRow={(record) => ({
                onClick: () => navigate(`/super-admin/expenses/${record.id}`),
                style: { cursor: "pointer" },
              })}
            />
          </Card>
        )}
      </PageShell>
    </AppLayout>
  );
}
