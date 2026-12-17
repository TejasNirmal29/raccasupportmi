import React, { useMemo, useState } from "react";
import {
  Avatar,
  Button,
  Card,
  Col,
  DatePicker,
  Flex,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  TimePicker,
  Timeline,
  Tooltip,
  Typography,
} from "antd";
import {
  ClearOutlined,
  ClockCircleOutlined,
  EditOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  FieldTimeOutlined,
  SearchOutlined,
  SettingOutlined,
  TeamOutlined,
  UploadOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import dayjs from "dayjs";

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
  useGetAttendanceTeamOptionsQuery,
  useUpdateAttendanceMutation,
} from "@redux/api/reportApi";
import AttendanceExportButton from "./ExportButton";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "#701a40";

const DATE_PRESETS = [
  { label: "Today", value: "today" },
  { label: "Yesterday", value: "yesterday" },
  { label: "This week", value: "this_week" },
  { label: "Last week", value: "last_week" },
  { label: "This month", value: "this_month" },
  { label: "Last month", value: "last_month" },
  { label: "Custom", value: "custom" },
];

function rangeFromPreset(preset) {
  const now = dayjs();
  const mondayOf = (d) => {
    const day = d.day(); // 0 = Sun
    const offset = day === 0 ? -6 : 1 - day;
    return d.add(offset, "day").startOf("day");
  };
  switch (preset) {
    case "today":
      return [now.startOf("day"), now.endOf("day")];
    case "yesterday": {
      const d = now.subtract(1, "day");
      return [d.startOf("day"), d.endOf("day")];
    }
    case "this_week":
      return [mondayOf(now), now.endOf("day")];
    case "last_week": {
      const start = mondayOf(now).subtract(7, "day");
      return [start, start.add(6, "day").endOf("day")];
    }
    case "this_month":
      return [now.startOf("month"), now.endOf("month")];
    case "last_month": {
      const d = now.subtract(1, "month");
      return [d.startOf("month"), d.endOf("month")];
    }
    default:
      return [now.startOf("month"), now.endOf("month")];
  }
}

function SummaryCard({ icon, label, value, color = BRAND, sub }) {
  return (
    <Card
      size="small"
      style={{
        borderRadius: 12,
        border: "1px solid #e2e8f0",
        height: "100%",
      }}
      styles={{ body: { padding: "14px 16px" } }}
    >
      <Flex gap={12} align="flex-start">
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            background: `${color}14`,
            color,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            flexShrink: 0,
          }}
        >
          {icon}
        </div>
        <div style={{ minWidth: 0 }}>
          <Text type="secondary" style={{ fontSize: 12, display: "block" }}>
            {label}
          </Text>
          <Text strong style={{ fontSize: 22, lineHeight: 1.2, color }}>
            {value}
          </Text>
          {sub ? (
            <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
              {sub}
            </Text>
          ) : null}
        </div>
      </Flex>
    </Card>
  );
}

export default function TeamAttendanceReport() {
  const notify = useNotifier();
  const navigate = useNavigate();
  const { can } = useModulePermission();
  const canEdit = can(MODULE.ATTENDANCE, "edit");
  const { branchQueryParam, hydrated, membershipError } = useBranch();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [preset, setPreset] = useState("this_month");
  const [range, setRange] = useState(() => rangeFromPreset("this_month"));
  const [status, setStatus] = useState(undefined);
  const [teamMember, setTeamMember] = useState(undefined);
  const [editRow, setEditRow] = useState(null);
  const [viewDay, setViewDay] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [form] = Form.useForm();

  const { data: teamOptionsRes } = useGetAttendanceTeamOptionsQuery(
    { branchId: branchQueryParam },
    { skip: !hydrated || branchQueryParam === undefined || membershipError },
  );

  const teamOptions = useMemo(() => {
    const list = Array.isArray(teamOptionsRes)
      ? teamOptionsRes
      : Array.isArray(teamOptionsRes?.data)
        ? teamOptionsRes.data
        : Array.isArray(teamOptionsRes?.data?.data)
          ? teamOptionsRes.data.data
          : [];
    return list.map((member) => ({
      value: `${member.memberType}:${member.id}`,
      label: `${member.name || "Team member"}${
        member.code ? ` (${member.code})` : ""
      }`,
    }));
  }, [teamOptionsRes]);

  const [memberType, memberId] = teamMember
    ? String(teamMember).split(":")
    : [];

  const hasFilters = Boolean(
    search ||
      status ||
      teamMember ||
      preset !== "this_month",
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
      memberType,
      memberId,
    }),
    [
      branchQueryParam,
      debouncedSearch,
      page,
      limit,
      range,
      status,
      memberType,
      memberId,
    ],
  );

  const { data: response, isFetching, refetch } = useGetAttendanceQuery(params, {
    skip: !hydrated || branchQueryParam === undefined || membershipError,
  });

  const [updateAttendance, { isLoading: saving }] =
    useUpdateAttendanceMutation();

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;
  const summary = response?.data?.summary ?? {};
  const emptyFiltered =
    !isFetching && (meta?.total ?? 0) === 0 && hasFilters;
  const emptyUnfiltered =
    !isFetching && (meta?.total ?? 0) === 0 && !hasFilters;

  const handleReset = () => {
    setSearch("");
    setPreset("this_month");
    setRange(rangeFromPreset("this_month"));
    setStatus(undefined);
    setTeamMember(undefined);
    setPage(1);
  };

  const applyPreset = (value) => {
    setPreset(value);
    setPage(1);
    if (value !== "custom") {
      setRange(rangeFromPreset(value));
    }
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
      setViewDay(null);
      form.resetFields();
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const mapLink = (loc) => {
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
  };

  const columns = [
    {
      title: "Date",
      dataIndex: "date",
      key: "date",
      width: 120,
      render: (v) =>
        v ? dayjs(String(v).slice(0, 10)).format("DD MMM YYYY") : "—",
    },
    {
      title: "Person",
      key: "technician",
      render: (_, row) => {
        const name = row.technician?.fullName || row.user?.name || "—";
        const sub = row.technician
          ? `${row.technician.techId || ""}${
              row.technician.city ? ` · ${row.technician.city}` : ""
            }`
          : row.user
            ? "Super Admin"
            : "";
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Avatar style={{ background: BRAND }}>
              {name?.[0] || <UserOutlined />}
            </Avatar>
            <div>
              <Text strong>{name}</Text>
              {sub ? (
                <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                  {sub}
                </Text>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      title: "Branch",
      key: "branch",
      width: 140,
      render: (_, row) => row.branch?.name || "—",
    },
    {
      title: "Morning",
      key: "morning",
      width: 150,
      render: (_, row) => (
        <div>
          <Text>
            {row.isLeave
              ? "Leave"
              : row.morningIn
                ? dayjs(row.morningIn).format("HH:mm")
                : "—"}
          </Text>
          {row.morningPlaceName ? (
            <Text style={{ display: "block", fontSize: 12 }}>
              {row.morningPlaceName}
            </Text>
          ) : row.leave?.leaveType ? (
            <Text style={{ display: "block", fontSize: 12 }}>
              {String(row.leave.leaveType).toLowerCase()} leave
            </Text>
          ) : null}
          {row.isLeave ? null : (
            <div style={{ marginTop: 2 }}>{mapLink(row.morningInLocation)}</div>
          )}
        </div>
      ),
    },
    {
      title: "Evening",
      key: "evening",
      width: 150,
      render: (_, row) => (
        <div>
          <Text>
            {row.isLeave
              ? "—"
              : row.eveningOut
                ? dayjs(row.eveningOut).format("HH:mm")
                : "—"}
          </Text>
          {row.eveningPlaceName ? (
            <Text style={{ display: "block", fontSize: 12 }}>
              {row.eveningPlaceName}
            </Text>
          ) : null}
          {row.isLeave ? null : (
            <div style={{ marginTop: 2 }}>{mapLink(row.eveningOutLocation)}</div>
          )}
        </div>
      ),
    },
    {
      title: "Visits",
      key: "visits",
      width: 90,
      render: (_, row) => (row.isLeave ? "—" : row.visitsCount ?? 0),
    },
    {
      title: "Hours",
      dataIndex: "totalHours",
      key: "totalHours",
      width: 90,
      render: (v, row) =>
        row.isLeave ? "0.00" : v != null ? Number(v).toFixed(2) : "—",
    },
    {
      title: "Status",
      dataIndex: "isOpen",
      key: "isOpen",
      width: 110,
      render: (open, row) =>
        row.isLeave ? (
          <Tag color="gold">On leave</Tag>
        ) : open ? (
          <Tag color="processing">On shift</Tag>
        ) : (
          <Tag color="success">Day ended</Tag>
        ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 100,
      fixed: "right",
      render: (_, row) => (
        <Space size={4}>
          <Tooltip title="View all stops today">
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              aria-label="View day"
              onClick={() => setViewDay(row)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <PageActionBar>
          <AttendanceExportButton
            filters={{
              branchId: branchQueryParam,
              search: debouncedSearch || undefined,
              dateFrom: range?.[0]?.format("YYYY-MM-DD"),
              dateTo: range?.[1]?.format("YYYY-MM-DD"),
              status,
              memberType,
              memberId,
            }}
          />
          <Button
            icon={<SettingOutlined />}
            onClick={() => navigate("/super-admin/attendance/settings")}
          >
            Settings
          </Button>
          {canEdit ? (
            <Button icon={<UploadOutlined />} onClick={() => setBulkOpen(true)}>
              Bulk upload
            </Button>
          ) : null}
        </PageActionBar>
      </div>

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
            <Select
              value={preset}
              options={DATE_PRESETS}
              style={{ width: 140 }}
              onChange={applyPreset}
            />
            <RangePicker
              allowClear={false}
              value={range}
              format="DD-MMM-YYYY"
              style={{ width: 260 }}
              onChange={(v) => {
                if (v?.[0] && v?.[1]) {
                  setRange(v);
                  setPreset("custom");
                  setPage(1);
                }
              }}
            />
            <Select
              allowClear
              placeholder="Status"
              style={{ width: 140 }}
              value={status}
              options={[
                { value: "open", label: "On shift" },
                { value: "closed", label: "Day ended" },
                { value: "leave", label: "On leave" },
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
              placeholder="Team member"
              style={{ minWidth: 200 }}
              value={teamMember}
              options={teamOptions}
              onChange={(v) => {
                setTeamMember(v);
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

          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={12} sm={8} md={6}>
              <SummaryCard
                icon={<FieldTimeOutlined />}
                label="Days"
                value={summary.total ?? meta?.total ?? 0}
                sub={
                  range?.[0] && range?.[1]
                    ? `${range[0].format("DD MMM")} – ${range[1].format("DD MMM")}`
                    : undefined
                }
              />
            </Col>
            <Col xs={12} sm={8} md={6}>
              <SummaryCard
                icon={<ClockCircleOutlined />}
                label="On shift"
                value={summary.open ?? 0}
                color="#0284c7"
              />
            </Col>
            <Col xs={12} sm={8} md={6}>
              <SummaryCard
                icon={<ClockCircleOutlined />}
                label="Day ended"
                value={summary.closed ?? 0}
                color="#15803d"
              />
            </Col>
            <Col xs={12} sm={8} md={6}>
              <SummaryCard
                icon={<TeamOutlined />}
                label="Team members"
                value={summary.uniqueTeamMembers ?? summary.uniqueTechnicians ?? 0}
                sub={
                  `${summary.leave ?? 0} leave days · ${Number(
                    summary.totalHours ?? 0,
                  ).toFixed(2)} hrs`
                }
                color="#7c3aed"
              />
            </Col>
          </Row>

          {emptyUnfiltered ? (
            <PageEmpty
              title="No attendance in this period"
              description="Try another date range, or wait for team members to clock in."
            />
          ) : emptyFiltered ? (
            <PageEmpty
              title="No matching attendance"
              description="Try clearing filters or widening the date range."
              actionLabel="Reset filters"
              onAction={handleReset}
            />
          ) : (
            <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
              <DataTable
                rowKey="id"
                loading={isFetching}
                columns={columns}
                dataSource={rows}
                meta={meta}
                scroll={{ x: 1100 }}
                onChange={(p, ps) => {
                  setPage(p);
                  setLimit(ps);
                }}
              />
            </Card>
          )}
        </>
      )}

      <Modal
        title={
          viewDay
            ? `${viewDay.technician?.fullName || viewDay.user?.name || "Person"} · ${
                viewDay.date
                  ? dayjs(String(viewDay.date).slice(0, 10)).format(
                      "DD MMM YYYY",
                    )
                  : ""
              }`
            : "Day timeline"
        }
        open={Boolean(viewDay)}
        onCancel={() => setViewDay(null)}
        footer={<Button onClick={() => setViewDay(null)}>Close</Button>}
        width={560}
        destroyOnClose
      >
        {viewDay ? (
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Space wrap>
              <Tag
                color={
                  viewDay.isLeave
                    ? "gold"
                    : viewDay.isOpen
                      ? "processing"
                      : "success"
                }
              >
                {viewDay.isLeave
                  ? "On leave"
                  : viewDay.isOpen
                    ? "On shift"
                    : "Day ended"}
              </Tag>
              <Text type="secondary">
                {viewDay.isLeave
                  ? `${String(viewDay.leave?.leaveType || "Approved").toLowerCase()} leave`
                  : `Morning ${
                      viewDay.morningIn
                        ? dayjs(viewDay.morningIn).format("HH:mm")
                        : "—"
                    }${
                      viewDay.morningPlaceName
                        ? ` (${viewDay.morningPlaceName})`
                        : ""
                    } · Evening ${
                      viewDay.eveningOut
                        ? dayjs(viewDay.eveningOut).format("HH:mm")
                        : "—"
                    }${
                      viewDay.eveningPlaceName
                        ? ` (${viewDay.eveningPlaceName})`
                        : ""
                    } · ${viewDay.visitsCount ?? 0} visit${
                      (viewDay.visitsCount ?? 0) === 1 ? "" : "s"
                    } · ${
                      viewDay.totalHours != null
                        ? `${Number(viewDay.totalHours).toFixed(2)}h`
                        : "—"
                    }`}
              </Text>
            </Space>
            {viewDay.isLeave ? null : (
              <Timeline
                items={(viewDay.segments || []).map((seg) => {
                const kindLabel =
                  seg.kind === "VISIT"
                    ? seg.placeName
                      ? `Visit · ${seg.placeName}`
                      : `Visit #${seg.sequence}`
                    : seg.placeName
                      ? `Morning · ${seg.placeName}`
                      : "Morning clock-in";
                return {
                  color: seg.isOpen ? "green" : BRAND,
                  children: (
                    <div>
                      <Space wrap size={6}>
                        <Text strong>{kindLabel}</Text>
                        {seg.isOpen ? (
                          <Tag color="success">Open</Tag>
                        ) : (
                          <Tag>Closed</Tag>
                        )}
                        {canEdit ? (
                          <Button
                            type="link"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => {
                              openEdit(seg);
                            }}
                          >
                            Edit
                          </Button>
                        ) : null}
                      </Space>
                      <div style={{ marginTop: 4 }}>
                        <Text type="secondary">
                          In{" "}
                          {seg.clockIn
                            ? dayjs(seg.clockIn).format("HH:mm")
                            : "—"}
                          {seg.clockOut
                            ? ` · Out ${dayjs(seg.clockOut).format("HH:mm")}`
                            : ""}
                          {seg.hoursWorked != null
                            ? ` · ${Number(seg.hoursWorked).toFixed(2)}h`
                            : ""}
                        </Text>
                      </div>
                      {seg.clockOutPlaceName ? (
                        <div style={{ marginTop: 2 }}>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            Clock-out place: {seg.clockOutPlaceName}
                          </Text>
                        </div>
                      ) : null}
                      {seg.internalNote && String(seg.internalNote).trim() ? (
                        <div style={{ marginTop: 6 }}>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            Internal note:
                          </Text>
                          <div style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>
                            {seg.internalNote}
                          </div>
                        </div>
                      ) : null}
                      <Space wrap size={8} style={{ marginTop: 6 }}>
                        {seg.clockInLocation
                          ? mapLink(seg.clockInLocation)
                          : null}
                        {seg.clockOutLocation
                          ? mapLink(seg.clockOutLocation)
                          : null}
                      </Space>
                    </div>
                  ),
                };
                })}
              />
            )}
          </Space>
        ) : null}
      </Modal>

      <Modal
        title={
          editRow
            ? `Edit attendance · ${editRow.technician?.fullName || editRow.user?.name || editRow.placeName || ""}`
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
                ? dayjs(String(editRow.date).slice(0, 10)).format("DD MMM YYYY")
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
          "Replace EXAMPLE in the gray demo row (or add rows under the blue header).",
          "date = YYYY-MM-DD · clockIn/clockOut = HH:mm (India time).",
          "Same techId + date again updates that day. Blank clockOut = still open.",
        ]}
        onSuccess={() => refetch()}
      />
    </>
  );
}
