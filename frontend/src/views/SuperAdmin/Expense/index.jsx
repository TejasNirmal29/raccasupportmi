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
  Dropdown,
  Modal,
  Form,
  Space,
  Tooltip,
  Empty,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  ClearOutlined,
  FilterFilled,
  MoreOutlined,
  EyeOutlined,
  CheckOutlined,
  CloseOutlined,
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
import StatusTag from "@components/StatusTag";
import {
  useListAllExpensesQuery,
  useApproveExpenseMutation,
} from "@redux/api/expenseApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const { TextArea } = Input;
const BRAND = "#1a3a70";

const CATEGORY_MAP = {
  LOGISTICS: { label: "Logistics", color: "geekblue" },
  STATIONARY: { label: "Office Stationary", color: "purple" },
  TRAVEL: { label: "Travel", color: "cyan" },
  FOOD: { label: "Food / Meals", color: "orange" },
  STAY: { label: "Stay", color: "gold" },
  OTHER: { label: "Other", color: "default" },
};

const STATUS_LABELS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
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

// Standalone reject modal — keeps form state isolated
function RejectModal({ open, onConfirm, onCancel, loading }) {
  const [form] = Form.useForm();
  const handleOk = async () => {
    const { reason } = await form.validateFields();
    onConfirm(reason);
    form.resetFields();
  };
  return (
    <Modal
      open={open}
      title="Reject Expense"
      okText="Reject"
      okButtonProps={{ danger: true, loading }}
      onOk={handleOk}
      onCancel={() => {
        form.resetFields();
        onCancel();
      }}
      destroyOnClose
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item
          name="reason"
          label="Rejection Reason"
          rules={[
            { required: true, message: "Provide a reason" },
            { min: 5, message: "At least 5 characters" },
            { max: 500, message: "Max 500 characters" },
          ]}
        >
          <TextArea
            rows={3}
            placeholder="Why is this expense being rejected?"
            maxLength={500}
            showCount
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function AdminExpenseList() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.EXPENSES, "create");
  const canApproveExpense = can(MODULE.EXPENSES, "approve");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [dateRange, setDateRange] = useState([]);
  const [statusFilter, setStatus] = useState(undefined);
  const [categoryFilter, setCategory] = useState(undefined);
  const [submitterFilter, setSubmitter] = useState(undefined);

  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [approveExpense, { isLoading: isActing }] = useApproveExpenseMutation();

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: statusFilter,
      category: categoryFilter,
      submitterType: submitterFilter,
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
      submitterFilter,
      dateRange,
      branchQueryParam,
    ],
  );

  const exportFilters = {
    search: debouncedSearch || undefined,
    status: statusFilter,
    category: categoryFilter,
    submitterType: submitterFilter,
    dateFrom: dateRange?.[0]
      ? dayjs(dateRange[0]).format("YYYY-MM-DD")
      : undefined,
    dateTo: dateRange?.[1]
      ? dayjs(dateRange[1]).format("YYYY-MM-DD")
      : undefined,
    branchId: branchQueryParam,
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
    setPage(1);
  };
  const hasFilters =
    search ||
    dateRange.length ||
    statusFilter ||
    categoryFilter ||
    submitterFilter;

  const handleApprove = async (id) => {
    try {
      await approveExpense({ id, status: "APPROVED" }).unwrap();
      notify("success", { message: "Expense Approved" });
      setApproveTarget(null);
    } catch (err) {
      notify("error", {
        message: "Approval Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleReject = async (reason) => {
    try {
      await approveExpense({
        id: rejectTarget.id,
        status: "REJECTED",
        rejectionReason: reason,
      }).unwrap();
      notify("success", { message: "Expense Rejected" });
      setRejectTarget(null);
    } catch (err) {
      notify("error", {
        message: "Rejection Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const columns = useMemo(
    () => [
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
        width: 120,
        ...colFilter("select", [
          { label: "Pending", value: "PENDING" },
          { label: "Approved", value: "APPROVED" },
          { label: "Rejected", value: "REJECTED" },
        ]),
        filteredValue: statusFilter ? [statusFilter] : null,
        onFilter: () => true,
        render: (s) => (
          <StatusTag status={s} label={STATUS_LABELS[s] ?? s} />
        ),
      },
      {
        title: "Actions",
        align: "center",
        width: 120, // Increased slightly to accommodate three icons
        fixed: "right",
        render: (_, row) => {
          const isPending = row.status === "PENDING";
          return (
            <Space size="middle" onClick={(e) => e.stopPropagation()}>
              {isPending && canApproveExpense && (
                <>
                  <Tooltip title="Approve">
                    <Button
                      type="text"
                      shape="circle"
                      icon={<CheckOutlined style={{ color: "#16a34a" }} />}
                      onClick={() => setApproveTarget(row)}
                    />
                  </Tooltip>
                  <Tooltip title="Reject">
                    <Button
                      type="text"
                      shape="circle"
                      danger
                      icon={<CloseOutlined />}
                      onClick={() => setRejectTarget(row)}
                    />
                  </Tooltip>
                </>
              )}
            </Space>
          );
        },
      },
    ],
    [navigate, statusFilter, categoryFilter, dateRange, canApproveExpense],
  );

  // DataTable calls onChange(currentPage, pageSize, filters)
  const handleTableChange = (currentPage, pageSize, filters) => {
    setPage(currentPage);
    setLimit(pageSize);
    if (filters?.spentAt) setDateRange(filters.spentAt[0] || []);
    else setDateRange([]);
    setStatus(filters?.status?.[0]);
    setCategory(filters?.category?.[0]);
  };

  return (
    <AppLayout>
      <PageShell
        title="Expense Reports"
        subtitle="Review, approve, and manage all submitted expenses"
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
            placeholder="Search by name, description, PO number…"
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
        </FilterBar>

        {/* Table */}
        {membershipError ? (
          <Card style={{ borderRadius: 12 }}>
            <Empty description="No branch assigned. Contact an admin." />
          </Card>
        ) : (
          <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
            <DataTable
              rowKey="id"
              columns={columns}
              dataSource={response?.data?.data ?? []}
              loading={isFetching}
              meta={response?.data?.meta}
              onChange={handleTableChange}
              onRow={(record) => ({
                onClick: () => navigate(`/super-admin/expenses/${record.id}`),
                style: { cursor: "pointer" },
              })}
            />
          </Card>
        )}

        {/* Approve confirm */}
        <Modal
          open={!!approveTarget}
          title="Approve Expense"
          okText="Approve"
          okButtonProps={{
            style: { background: "#16a34a", borderColor: "#16a34a" },
            loading: isActing,
          }}
          onOk={() => handleApprove(approveTarget?.id)}
          onCancel={() => setApproveTarget(null)}
        >
          <Text>
            Approve{" "}
            <Text strong>
              ₹
              {approveTarget
                ? Number(approveTarget.amount).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                  })
                : ""}
            </Text>{" "}
            submitted by{" "}
            <Text strong>{approveTarget?.submittedByActorName}</Text>?
          </Text>
        </Modal>

        {/* Reject modal */}
        <RejectModal
          open={!!rejectTarget}
          loading={isActing}
          onConfirm={handleReject}
          onCancel={() => setRejectTarget(null)}
        />
      </PageShell>
    </AppLayout>
  );
}
