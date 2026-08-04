import React, { useMemo, useState } from "react";
import {
  Input,
  Button,
  Card,
  Select,
  Space,
  Modal,
  Form,
  DatePicker,
  InputNumber,
  Tooltip,
} from "antd";
import {
  PlusOutlined,
  CheckOutlined,
  CloseOutlined,
  StopOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  useListLeaveRequestsQuery,
  useCreateLeaveRequestMutation,
  useApproveLeaveRequestMutation,
  useRejectLeaveRequestMutation,
  useCancelLeaveRequestMutation,
} from "@redux/api/leaveApi";

const BRAND = "#ea580c";

const STATUS_COLORS = {
  PENDING: "gold",
  APPROVED: "success",
  REJECTED: "error",
  CANCELLED: "default",
};

const LEAVE_TYPES = [
  { value: "CASUAL", label: "Casual" },
  { value: "SICK", label: "Sick" },
  { value: "EARNED", label: "Earned" },
  { value: "UNPAID", label: "Unpaid" },
  { value: "OTHER", label: "Other" },
];

export default function LeaveList() {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canApprove = can(MODULE.LEAVE, "approve");
  const canCreate = can(MODULE.LEAVE, "create");
  const { branchQueryParam, createBranchId, membershipError } = useBranch();

  const [status, setStatus] = useState(undefined);
  const [leaveType, setLeaveType] = useState(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(null); // { id, action }
  const [form] = Form.useForm();
  const [reviewForm] = Form.useForm();

  const params = useMemo(
    () => ({
      page,
      limit,
      status,
      leaveType,
      branchId: branchQueryParam,
    }),
    [page, limit, status, leaveType, branchQueryParam],
  );

  const { data: response, isFetching } = useListLeaveRequestsQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const [createLeave, { isLoading: creating }] = useCreateLeaveRequestMutation();
  const [approveLeave, { isLoading: approving }] =
    useApproveLeaveRequestMutation();
  const [rejectLeave, { isLoading: rejecting }] =
    useRejectLeaveRequestMutation();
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
        ...(createBranchId ? { branchId: createBranchId } : {}),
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

  const handleReview = async () => {
    try {
      const values = await reviewForm.validateFields();
      const body = { reviewNotes: values.reviewNotes || undefined };
      if (reviewOpen.action === "approve") {
        await approveLeave({ id: reviewOpen.id, ...body }).unwrap();
        notify("success", { message: "Leave approved" });
      } else {
        await rejectLeave({ id: reviewOpen.id, ...body }).unwrap();
        notify("success", { message: "Leave rejected" });
      }
      setReviewOpen(null);
      reviewForm.resetFields();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Action failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleCancel = async (id) => {
    try {
      await cancelLeave(id).unwrap();
      notify("success", { message: "Leave cancelled" });
    } catch (err) {
      notify("error", {
        message: "Cancel failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const columns = [
    {
      title: "Employee",
      key: "who",
      render: (_, row) =>
        row.user?.name || row.technician?.fullName || "—",
    },
    {
      title: "Type",
      dataIndex: "leaveType",
      key: "leaveType",
      width: 100,
    },
    {
      title: "From",
      dataIndex: "startDate",
      key: "startDate",
      width: 110,
      render: (v) => (v ? dayjs(v).format("DD-MMM-YYYY") : "—"),
    },
    {
      title: "To",
      dataIndex: "endDate",
      key: "endDate",
      width: 110,
      render: (v) => (v ? dayjs(v).format("DD-MMM-YYYY") : "—"),
    },
    {
      title: "Days",
      dataIndex: "days",
      key: "days",
      width: 70,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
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
      width: 180,
      fixed: "right",
      render: (_, row) => (
        <Space size="small">
          {canApprove && row.status === "PENDING" && (
            <>
              <Tooltip title="Approve">
                <Button
                  type="text"
                  size="small"
                  icon={<CheckOutlined style={{ color: "#16a34a" }} />}
                  aria-label="Approve leave"
                  onClick={() => setReviewOpen({ id: row.id, action: "approve" })}
                />
              </Tooltip>
              <Tooltip title="Reject">
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<CloseOutlined />}
                  aria-label="Reject leave"
                  onClick={() => setReviewOpen({ id: row.id, action: "reject" })}
                />
              </Tooltip>
            </>
          )}
          {["PENDING", "APPROVED"].includes(row.status) && (
            <Tooltip title="Cancel leave">
              <Button
                type="text"
                size="small"
                icon={<StopOutlined />}
                aria-label="Cancel leave"
                onClick={() => handleCancel(row.id)}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Leave"
        subtitle="Leave requests and approvals"
        roleTag="HR"
        backPath="/super-admin/home"
        extra={
          canCreate ? (
            <PageActionBar>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => {
                  form.resetFields();
                  form.setFieldsValue({ leaveType: "CASUAL" });
                  setCreateOpen(true);
                }}
              >
                Request Leave
              </Button>
            </PageActionBar>
          ) : null
        }
      >
        <FilterBar>
          <Select
            allowClear
            placeholder="Status"
            style={{ width: 160 }}
            options={Object.keys(STATUS_COLORS).map((v) => ({
              value: v,
              label: v,
            }))}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
          <Select
            allowClear
            placeholder="Leave type"
            style={{ width: 160 }}
            options={LEAVE_TYPES}
            value={leaveType}
            onChange={(v) => {
              setLeaveType(v);
              setPage(1);
            }}
          />
        </FilterBar>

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
          />
        </Card>
      </PageShell>

      <Modal
        open={createOpen}
        title="Request Leave"
        okText="Submit"
        okButtonProps={{
          loading: creating,
          style: { background: BRAND, borderColor: BRAND },
        }}
        onOk={handleCreate}
        onCancel={() => setCreateOpen(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="leaveType"
            label="Leave Type"
            rules={[{ required: true }]}
          >
            <Select options={LEAVE_TYPES} />
          </Form.Item>
          <Form.Item
            name="range"
            label="Dates"
            rules={[{ required: true, message: "Select date range" }]}
          >
            <DatePicker.RangePicker
              style={{ width: "100%" }}
              format="DD-MMM-YYYY"
            />
          </Form.Item>
          <Form.Item name="days" label="Days (optional)">
            <InputNumber min={0.5} max={365} step={0.5} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="reason" label="Reason">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(reviewOpen)}
        title={
          reviewOpen?.action === "approve" ? "Approve leave" : "Reject leave"
        }
        okText={reviewOpen?.action === "approve" ? "Approve" : "Reject"}
        okButtonProps={{
          loading: approving || rejecting,
          danger: reviewOpen?.action === "reject",
        }}
        onOk={handleReview}
        onCancel={() => setReviewOpen(null)}
        destroyOnClose
      >
        <Form form={reviewForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="reviewNotes" label="Notes (optional)">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </AppLayout>
  );
}
