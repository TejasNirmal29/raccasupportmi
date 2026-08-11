import React, { useMemo, useState } from "react";
import {
  Avatar,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  TimePicker,
  Tooltip,
  Typography,
} from "antd";
import {
  ClearOutlined,
  EditOutlined,
  EnvironmentOutlined,
  SearchOutlined,
  UploadOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import BulkImportModal from "@components/BulkImportModal";
import { PageEmpty } from "@components/PageStates";
import { mapsUrl } from "@utils/geolocation";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  useGetAttendanceQuery,
  useUpdateAttendanceMutation,
} from "@redux/api/reportApi";
import { useGetTechnicianOptionsQuery } from "@redux/api/technicianApi";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "var(--brand, #701a40)";

function monthRange() {
  return [dayjs().startOf("month"), dayjs().endOf("month")];
}

export default function AttendanceList() {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canEdit = can(MODULE.ATTENDANCE, "edit");
  const { branchQueryParam, hydrated, membershipError } = useBranch();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [range, setRange] = useState(() => monthRange());
  const [status, setStatus] = useState(undefined);
  const [technicianId, setTechnicianId] = useState(undefined);
  const [editRow, setEditRow] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [form] = Form.useForm();

  const { data: techOptionsRes } = useGetTechnicianOptionsQuery(
    { branchId: branchQueryParam },
    { skip: !hydrated || branchQueryParam === undefined || membershipError },
  );

  const techOptions = useMemo(() => {
    const list = Array.isArray(techOptionsRes)
      ? techOptionsRes
      : Array.isArray(techOptionsRes?.data)
        ? techOptionsRes.data
        : Array.isArray(techOptionsRes?.data?.data)
          ? techOptionsRes.data.data
          : [];
    return list.map((t) => ({
      value: t.id,
      label: `${t.fullName || t.name || "Technician"}${t.techId ? ` (${t.techId})` : ""}`,
    }));
  }, [techOptionsRes]);

  const hasFilters = Boolean(
    search ||
      status ||
      technicianId ||
      !range ||
      !range?.[0]?.isSame(dayjs().startOf("month"), "day") ||
      !range?.[1]?.isSame(dayjs().endOf("month"), "day"),
  );

  const params = useMemo(
    () => ({
      branchId: branchQueryParam,
      search: debouncedSearch || undefined,
      page,
      limit,
      dateFrom: range?.[0]?.format("YYYY-MM-DD"),
      dateTo: range?.[1]?.format("YYYY-MM-DD"),
      status,
      technicianId,
    }),
    [
      branchQueryParam,
      debouncedSearch,
      page,
      limit,
      range,
      status,
      technicianId,
    ],
  );

  const { data: response, isFetching, refetch } = useGetAttendanceQuery(params, {
    skip: !hydrated || branchQueryParam === undefined || membershipError,
  });

  const [updateAttendance, { isLoading: saving }] =
    useUpdateAttendanceMutation();

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;

  const handleReset = () => {
    setSearch("");
    setRange(monthRange());
    setStatus(undefined);
    setTechnicianId(undefined);
    setPage(1);
  };

  const openEdit = (row) => {
    setEditRow(row);
    const base = row.date ? dayjs(row.date) : dayjs();
    form.setFieldsValue({
      clockIn: row.clockIn
        ? dayjs(row.clockIn)
        : base.hour(9).minute(0).second(0),
      clockOut: row.clockOut ? dayjs(row.clockOut) : null,
    });
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (!editRow || !values.clockIn) return;

      // Attendance date is YYYY-MM-DD (UTC midnight from API) — don't use local dayjs.
      const ymd = editRow.date
        ? String(editRow.date).slice(0, 10)
        : new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
          }).format(new Date());
      const pad = (n) => String(n).padStart(2, "0");
      const toIstIso = (timeValue) => {
        if (!timeValue) return null;
        return new Date(
          `${ymd}T${pad(timeValue.hour())}:${pad(timeValue.minute())}:00+05:30`,
        ).toISOString();
      };

      let clockInIso = toIstIso(values.clockIn);
      let clockOutIso = toIstIso(values.clockOut);

      if (clockInIso && clockOutIso) {
        const inMs = new Date(clockInIso).getTime();
        let outMs = new Date(clockOutIso).getTime();
        if (outMs < inMs) {
          outMs += 24 * 60 * 60 * 1000;
          clockOutIso = new Date(outMs).toISOString();
        }
      }

      await updateAttendance({
        id: editRow.id,
        clockIn: clockInIso,
        clockOut: clockOutIso,
      }).unwrap();

      notify("success", { message: "Attendance updated" });
      setEditRow(null);
      form.resetFields();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const columns = [
    {
      title: "Date",
      dataIndex: "date",
      key: "date",
      width: 120,
      render: (v) => (v ? dayjs(v).format("DD MMM YYYY") : "—"),
    },
    {
      title: "Technician",
      key: "technician",
      render: (_, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar style={{ background: BRAND }}>
            {row.technician?.fullName?.[0] || <UserOutlined />}
          </Avatar>
          <div>
            <Text strong>{row.technician?.fullName}</Text>
            <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
              {row.technician?.techId}
              {row.technician?.city ? ` · ${row.technician.city}` : ""}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "Branch",
      key: "branch",
      width: 140,
      render: (_, row) => row.branch?.name || "—",
    },
    {
      title: "Clock In",
      dataIndex: "clockIn",
      key: "clockIn",
      width: 110,
      render: (v) => (v ? dayjs(v).format("HH:mm") : "—"),
    },
    {
      title: "In location",
      key: "clockInLocation",
      width: 100,
      render: (_, row) => {
        const loc = row.clockInLocation;
        if (!loc) return "—";
        const href = mapsUrl(loc.latitude, loc.longitude);
        return (
          <Tooltip
            title={`${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}${
              loc.accuracy != null ? ` · ±${Math.round(loc.accuracy)}m` : ""
            }`}
          >
            <a href={href} target="_blank" rel="noreferrer">
              <EnvironmentOutlined /> Map
            </a>
          </Tooltip>
        );
      },
    },
    {
      title: "Clock Out",
      dataIndex: "clockOut",
      key: "clockOut",
      width: 110,
      render: (v) => (v ? dayjs(v).format("HH:mm") : "—"),
    },
    {
      title: "Out location",
      key: "clockOutLocation",
      width: 100,
      render: (_, row) => {
        const loc = row.clockOutLocation;
        if (!loc) return "—";
        const href = mapsUrl(loc.latitude, loc.longitude);
        return (
          <Tooltip
            title={`${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}${
              loc.accuracy != null ? ` · ±${Math.round(loc.accuracy)}m` : ""
            }`}
          >
            <a href={href} target="_blank" rel="noreferrer">
              <EnvironmentOutlined /> Map
            </a>
          </Tooltip>
        );
      },
    },
    {
      title: "Hours",
      dataIndex: "hoursWorked",
      key: "hoursWorked",
      width: 90,
      render: (v) => (v != null ? Number(v).toFixed(2) : "—"),
    },
    {
      title: "Status",
      dataIndex: "isOpen",
      key: "isOpen",
      width: 110,
      render: (open) =>
        open ? (
          <Tag color="processing">Open</Tag>
        ) : (
          <Tag color="success">Closed</Tag>
        ),
    },
    ...(canEdit
      ? [
          {
            title: "Actions",
            key: "actions",
            width: 80,
            fixed: "right",
            render: (_, row) => (
              <Tooltip title="Edit attendance">
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  aria-label="Edit attendance"
                  onClick={() => openEdit(row)}
                />
              </Tooltip>
            ),
          },
        ]
      : []),
  ];

  return (
    <AppLayout>
      <PageShell
        title="Attendance"
        subtitle="Branch-wise technician clock-in / clock-out"
        roleTag="HR"
        backPath="/super-admin/home"
        extra={
          canEdit ? (
            <PageActionBar>
              <Button
                icon={<UploadOutlined />}
                onClick={() => setBulkOpen(true)}
              >
                Bulk upload
              </Button>
            </PageActionBar>
          ) : null
        }
      >
        {membershipError ? (
          <PageEmpty
            title="No branch assigned"
            description="Contact an administrator to get branch access."
          />
        ) : (
          <>
            <FilterBar
              extra={
                hasFilters ? (
                  <Button
                    type="link"
                    icon={<ClearOutlined />}
                    onClick={handleReset}
                  >
                    Reset
                  </Button>
                ) : null
              }
            >
              <RangePicker
                allowClear
                value={range}
                format="DD-MMM-YYYY"
                onChange={(v) => {
                  setRange(v);
                  setPage(1);
                }}
              />
              <Select
                allowClear
                placeholder="Status"
                style={{ width: 140 }}
                value={status}
                options={[
                  { value: "open", label: "Open" },
                  { value: "closed", label: "Closed" },
                ]}
                onChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
              />
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Technician"
                style={{ minWidth: 200 }}
                value={technicianId}
                options={techOptions}
                onChange={(v) => {
                  setTechnicianId(v);
                  setPage(1);
                }}
              />
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="Search name or tech ID"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                style={{ width: 220 }}
              />
            </FilterBar>

            <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
              <DataTable
                rowKey="id"
                loading={isFetching}
                columns={columns}
                dataSource={rows}
                meta={meta}
                onChange={(p, ps) => {
                  setPage(p);
                  setLimit(ps);
                }}
              />
            </Card>
          </>
        )}

        <Modal
          title={
            editRow
              ? `Edit attendance · ${editRow.technician?.fullName || ""}`
              : "Edit attendance"
          }
          open={Boolean(editRow)}
          onCancel={() => {
            setEditRow(null);
            form.resetFields();
          }}
          onOk={handleSave}
          okText="Save"
          confirmLoading={saving}
          destroyOnClose
        >
          {editRow && (
            <Space direction="vertical" size={4} style={{ marginBottom: 16 }}>
              <Text type="secondary">
                Date:{" "}
                {editRow.date
                  ? dayjs(editRow.date).format("DD MMM YYYY")
                  : "—"}
              </Text>
              <Text type="secondary">
                Branch: {editRow.branch?.name || "—"}
              </Text>
            </Space>
          )}
          <Form form={form} layout="vertical">
            <Form.Item
              name="clockIn"
              label="Clock in"
              rules={[{ required: true, message: "Clock-in is required" }]}
            >
              <TimePicker
                style={{ width: "100%" }}
                format="HH:mm"
                minuteStep={1}
                needConfirm={false}
              />
            </Form.Item>
            <Form.Item
              name="clockOut"
              label="Clock out"
              extra="Clear clock-out to leave the session open"
            >
              <TimePicker
                style={{ width: "100%" }}
                format="HH:mm"
                minuteStep={1}
                needConfirm={false}
                allowClear
              />
            </Form.Item>
          </Form>
        </Modal>
      </PageShell>

      <BulkImportModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk upload attendance"
        templateUrl="/reports/attendance/template"
        uploadUrl="/reports/attendance/upload"
        templateFilename="attendance-bulk-template.xlsx"
        entityLabel="attendance rows"
        accent="#701a40"
        requiredFields={["techId", "date", "clockIn"]}
        optionalFields={["clockOut"]}
        tips={[
          "Fill only tab 1_Fill_Attendance. Use Employee IDs from tab 2_Technicians.",
          "date = YYYY-MM-DD · clockIn/clockOut = HH:mm (India time).",
          "Same techId + date again updates that day. Blank clockOut = still open.",
        ]}
        onSuccess={() => refetch()}
      />
    </AppLayout>
  );
}
