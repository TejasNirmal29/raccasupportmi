import React, { useMemo, useState } from "react";
import {
  Button,
  Card,
  Select,
  Modal,
  Form,
  DatePicker,
  Input,
  InputNumber,
  Tooltip,
  Flex,
} from "antd";
import {
  PlusOutlined,
  StopOutlined,
  FilterFilled,
} from "@ant-design/icons";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  useListLeaveRequestsQuery,
  useCreateLeaveRequestMutation,
  useCancelLeaveRequestMutation,
} from "@redux/api/leaveApi";

const { RangePicker } = DatePicker;
const BRAND = "#701a40";

const STATUS_COLORS = {
  PENDING: "gold",
  APPROVED: "success",
  REJECTED: "error",
  CANCELLED: "default",
};

const STATUS_OPTIONS = Object.keys(STATUS_COLORS).map((s) => ({
  value: s,
  label: s,
}));

const LEAVE_TYPES = [
  { value: "CASUAL", label: "Casual" },
  { value: "SICK", label: "Sick" },
  { value: "EARNED", label: "Earned" },
  { value: "UNPAID", label: "Unpaid" },
  { value: "OTHER", label: "Other" },
];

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
            size="small"
            value={selectedKeys[0]}
            onChange={(val) => setSelectedKeys(val ? [val] : [])}
            style={{ width: 220 }}
          />
        ) : (
          <Select
            size="small"
            showSearch
            allowClear
            value={selectedKeys[0]}
            onChange={(val) => setSelectedKeys(val ? [val] : [])}
            style={{ width: 160 }}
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

export default function TechnicianLeave() {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.LEAVE, "create");

  const [status, setStatus] = useState(undefined);
  const [dateRange, setDateRange] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm();

  const params = useMemo(
    () => ({
      page,
      limit,
      status,
      dateFrom: dateRange?.[0]
        ? dayjs(dateRange[0]).format("YYYY-MM-DD")
        : undefined,
      dateTo: dateRange?.[1]
        ? dayjs(dateRange[1]).format("YYYY-MM-DD")
        : undefined,
    }),
    [page, limit, status, dateRange],
  );

  const { data: response, isFetching } = useListLeaveRequestsQuery(params);
  const [createLeave, { isLoading: creating }] = useCreateLeaveRequestMutation();
  const [cancelLeave] = useCancelLeaveRequestMutation();

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      await createLeave({
        leaveType: values.leaveType,
        startDate: values.range[0].format("YYYY-MM-DD"),
        endDate: values.range[1].format("YYYY-MM-DD"),
        days: values.days ?? undefined,
        reason: values.reason?.trim() || null,
      }).unwrap();
      notify("success", { message: "Leave request submitted" });
      setCreateOpen(false);
      form.resetFields();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Create failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleCancel = async (id) => {
    try {
      await cancelLeave(id).unwrap();
      notify("success", { message: "Leave request cancelled" });
    } catch (err) {
      notify("error", {
        message: "Cancel failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleTableChange = (
    currentPage,
    pageSize,
    filters,
    _sorter,
    extra,
  ) => {
    setLimit(pageSize);

    if (filters == null || typeof filters !== "object") {
      setPage(currentPage);
      return;
    }

    if (extra?.action === "paginate" || extra?.action === "sort") {
      setPage(currentPage);
      return;
    }

    if (Object.prototype.hasOwnProperty.call(filters, "startDate")) {
      setDateRange(filters.startDate?.[0] || []);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "status")) {
      setStatus(filters.status?.[0] || undefined);
    }
    setPage(1);
  };

  const columns = useMemo(
    () => [
      {
        title: "Type",
        dataIndex: "leaveType",
        key: "leaveType",
        render: (t) => LEAVE_TYPES.find((x) => x.value === t)?.label ?? t,
      },
      {
        title: "From",
        dataIndex: "startDate",
        key: "startDate",
        ...colFilter("date"),
        filteredValue: dateRange.length ? [dateRange] : null,
        onFilter: () => true,
        render: (d) => dayjs(d).format("DD MMM YYYY"),
      },
      {
        title: "To",
        dataIndex: "endDate",
        key: "endDate",
        render: (d) => dayjs(d).format("DD MMM YYYY"),
      },
      {
        title: "Days",
        dataIndex: "days",
        key: "days",
        width: 80,
      },
      {
        title: "Status",
        dataIndex: "status",
        key: "status",
        ...colFilter("select", STATUS_OPTIONS),
        filteredValue: status ? [status] : null,
        onFilter: () => true,
        render: (s) => <StatusTag status={s} colors={STATUS_COLORS} />,
      },
      {
        title: "Reason",
        dataIndex: "reason",
        key: "reason",
        ellipsis: true,
        render: (v) => v || "—",
      },
      {
        title: "Actions",
        key: "actions",
        width: 100,
        render: (_, row) =>
          (row.status === "PENDING" || row.status === "APPROVED") &&
          canCreate ? (
            <Tooltip title="Cancel leave request">
              <Button
                type="text"
                size="small"
                danger
                icon={<StopOutlined />}
                aria-label="Cancel leave request"
                onClick={() => handleCancel(row.id)}
              />
            </Tooltip>
          ) : null,
      },
    ],
    [status, dateRange, canCreate],
  );

  return (
    <AppLayout>
      <PageShell
        title="Leave"
        subtitle="Request time off and track your leave status"
        backPath="/technician/home"
        extra={
          canCreate ? (
            <PageActionBar>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, border: "none" }}
                onClick={() => setCreateOpen(true)}
              >
                Request leave
              </Button>
            </PageActionBar>
          ) : null
        }
      >
        <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
          <DataTable
            columns={columns}
            dataSource={rows}
            loading={isFetching}
            rowKey="id"
            onChange={handleTableChange}
            pagination={{
              current: meta?.page ?? page,
              pageSize: meta?.limit ?? limit,
              total: meta?.total ?? 0,
              onChange: (p, ps) => {
                setPage(p);
                setLimit(ps);
              },
            }}
            locale={{
              emptyText: (
                <PageEmpty
                  title="No leave requests"
                  description="Submit a leave request when you need time off."
                  actionLabel={canCreate ? "Request leave" : undefined}
                  onAction={canCreate ? () => setCreateOpen(true) : undefined}
                />
              ),
            }}
          />
        </Card>

        <Modal
          title="Request leave"
          open={createOpen}
          onCancel={() => setCreateOpen(false)}
          onOk={handleCreate}
          confirmLoading={creating}
          okText="Submit"
        >
          <Form form={form} layout="vertical" initialValues={{ leaveType: "CASUAL" }}>
            <Form.Item
              name="leaveType"
              label="Leave type"
              rules={[{ required: true }]}
            >
              <Select options={LEAVE_TYPES} />
            </Form.Item>
            <Form.Item
              name="range"
              label="Dates"
              rules={[{ required: true, message: "Select date range" }]}
            >
              <DatePicker.RangePicker style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="days" label="Days (optional)">
              <InputNumber min={0.5} max={365} step={0.5} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="reason" label="Reason">
              <Input.TextArea rows={3} maxLength={2000} showCount />
            </Form.Item>
          </Form>
        </Modal>
      </PageShell>
    </AppLayout>
  );
}
