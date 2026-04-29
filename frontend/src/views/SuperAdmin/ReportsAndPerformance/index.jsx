// src/pages/super-admin/Reports/SuperAdminReports.jsx
import React, { useState, useMemo } from "react";
import dayjs from "dayjs";
import {
  Row,
  Col,
  Card,
  Space,
  Select,
  Button,
  Typography,
  Flex,
  Spin,
  Empty,
  Tag,
  Badge,
  Input,
  Tabs,
  Table,
  Progress,
  Checkbox,
  DatePicker,
  message,
} from "antd";
import {
  UserOutlined,
  TrophyOutlined,
  FilterOutlined,
  ArrowLeftOutlined,
  SearchOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  FileTextOutlined,
  EnvironmentOutlined,
  ShopOutlined,
  RiseOutlined,
  BarChartOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import DataTable from "@components/DataTable";
import {
  useGetOverviewQuery,
  useGetTechReportQuery,
  useGetCustomerReportQuery,
} from "@redux/api/reportApi.js";
// FIX: import from "./Shared" (capital S) — matches the actual filename on disk
import {
  C,
  CARD_STYLE,
  fmt,
  KpiCard,
  StatusTag,
  PriorityTag,
  RankBadge,
  CompletionBar,
  PRESET_OPTIONS,
} from "./Shared";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";

const { Text, Title } = Typography;

const PIE_COLORS = [C.warn, C.purple, C.success];

// ─── Overview KPI Card ────────────────────────────────────────────────────────
function OvKpiCard({ icon, label, value, sub, color = C.brand, suffix = "" }) {
  return (
    <Card
      size="small"
      style={{
        borderRadius: 14,
        border: `1px solid ${C.border}`,
        height: "100%",
        overflow: "hidden",
      }}
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ borderTop: `3px solid ${color}`, padding: "14px 16px" }}>
        <Flex gap={10} align="flex-start">
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 9,
              flexShrink: 0,
              background: `${color}15`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              color,
            }}
          >
            {icon}
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
              {label}
            </Text>
            <Flex align="baseline" gap={3}>
              <Text strong style={{ fontSize: 20, lineHeight: 1.1, color }}>
                {value ?? 0}
              </Text>
              {suffix && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {suffix}
                </Text>
              )}
            </Flex>
            {sub && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                {sub}
              </Text>
            )}
          </div>
        </Flex>
      </div>
    </Card>
  );
}

// ─── Helper: Compute 10th date for a given preset ───────────────────────────
function compute10thDate(preset) {
  let base = dayjs();

  if (preset === "last_month") {
    base = base.subtract(1, "month");
  }

  return base.date(10).format("YYYY-MM-DD");
}

// ─── Overview Panel ───────────────────────────────────────────────────────────
function OverviewPanel({ preset, from, to }) {
  const params = from && to ? { from, to } : { preset };
  const { data: res, isLoading, isFetching } = useGetOverviewQuery(params);
  const report = res?.data?.data;
  const kpis = report?.kpis;
  const trend = report?.dailyTrend ?? [];
  const byCategory = report?.byCategory ?? [];
  const byCity = report?.byCity ?? [];
  const topTech = report?.topTechnicians ?? [];
  const topCust = report?.topCustomers ?? [];

  const pieData = [
    { name: "Pending", value: kpis?.pending ?? 0 },
    { name: "In Progress", value: kpis?.partialDone ?? 0 },
    { name: "Done", value: kpis?.done ?? 0 },
  ];

  const topTechCols = [
    {
      title: "#",
      dataIndex: "rank",
      width: 44,
      render: (v) => <RankBadge rank={v} />,
    },
    {
      title: "Technician",
      key: "tech",
      render: (_, r) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>
            {r.fullName}
          </Text>
          <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
            {r.city}
          </Text>
        </div>
      ),
    },
    {
      title: "Done",
      dataIndex: "done",
      width: 60,
      align: "center",
      render: (v) => (
        <Tag color="green" style={{ fontWeight: 700 }}>
          {v}
        </Tag>
      ),
    },
    { title: "Total", dataIndex: "totalCalls", width: 60, align: "center" },
    {
      title: "Rate",
      dataIndex: "completionRate",
      width: 110,
      render: (v) => <CompletionBar rate={v} />,
    },
  ];

  const topCustCols = [
    {
      title: "Customer",
      dataIndex: "companyName",
      render: (v, r) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>
            {v}
          </Text>
          <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
            {r.city} · {r.category}
          </Text>
        </div>
      ),
    },
    {
      title: "Total",
      dataIndex: ["tickets", "total"],
      width: 60,
      align: "center",
      render: (v) => (
        <Text strong style={{ color: C.brand }}>
          {v}
        </Text>
      ),
    },
    {
      title: "Done",
      dataIndex: ["tickets", "done"],
      width: 60,
      align: "center",
      render: (v) => <Tag color="green">{v}</Tag>,
    },
    {
      title: "Rate",
      dataIndex: ["tickets", "completionRate"],
      width: 110,
      render: (v) => <CompletionBar rate={v} />,
    },
  ];

  const cityCols = [
    {
      title: "City",
      dataIndex: "city",
      render: (v) => (
        <Flex gap={6} align="center">
          <EnvironmentOutlined style={{ color: "#94a3b8" }} />
          <Text strong>{v}</Text>
        </Flex>
      ),
    },
    {
      title: "Techs",
      dataIndex: "totalTechnicians",
      width: 70,
      align: "center",
    },
    {
      title: "Tickets",
      dataIndex: "totalTickets",
      width: 80,
      align: "center",
      render: (v) => (
        <Text strong style={{ color: C.brand }}>
          {v}
        </Text>
      ),
    },
    {
      title: "Done",
      dataIndex: "done",
      width: 65,
      align: "center",
      render: (v) => <Tag color="green">{v}</Tag>,
    },
    {
      title: "Rate",
      dataIndex: "completionRate",
      width: 110,
      render: (v) => <CompletionBar rate={v} />,
    },
  ];

  const catCols = [
    {
      title: "Category",
      dataIndex: "categoryName",
      render: (v) => <Text strong>{v}</Text>,
    },
    {
      title: "Total",
      dataIndex: "total",
      width: 65,
      align: "center",
      render: (v) => (
        <Text strong style={{ color: C.brand }}>
          {v}
        </Text>
      ),
    },
    {
      title: "Done",
      dataIndex: "done",
      width: 60,
      align: "center",
      render: (v) => <Tag color="green">{v}</Tag>,
    },
    {
      title: "Pending",
      dataIndex: "pending",
      width: 72,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="orange">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Rate",
      dataIndex: "completionRate",
      width: 110,
      render: (v) => <CompletionBar rate={v} />,
    },
  ];

  if (isLoading)
    return (
      <Flex justify="center" style={{ padding: 60 }}>
        <Spin size="large" />
      </Flex>
    );
  if (!report) return <Empty description="No overview data" />;

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {/* KPIs */}
      <Row gutter={[12, 12]}>
        {[
          {
            icon: <FileTextOutlined />,
            label: "Total Tickets",
            value: kpis?.totalTickets,
            color: C.brand,
          },
          {
            icon: <ClockCircleOutlined />,
            label: "Pending",
            value: kpis?.pending,
            color: C.warn,
          },
          {
            icon: <SyncOutlined />,
            label: "In Progress",
            value: kpis?.partialDone,
            color: C.purple,
          },
          {
            icon: <CheckCircleOutlined />,
            label: "Completed",
            value: kpis?.done,
            color: C.success,
            sub: `${kpis?.completionRate ?? 0}% rate`,
          },
          {
            icon: <UserOutlined />,
            label: "Active Technicians",
            value: kpis?.activeTechnicians,
            color: C.sky,
            sub: `of ${kpis?.totalTechnicians ?? 0} total`,
          },
          {
            icon: <ShopOutlined />,
            label: "Active Customers",
            value: kpis?.activeCustomers,
            color: "#e11d48",
          },
        ].map((k) => (
          <Col xs={12} sm={8} md={4} key={k.label}>
            <OvKpiCard {...k} />
          </Col>
        ))}
      </Row>

      {/* Trend + Pie */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={16}>
          <Card
            size="small"
            style={CARD_STYLE}
            title={
              <Space>
                <RiseOutlined style={{ color: C.brand }} />
                <Text strong>Daily Ticket Trend</Text>
              </Space>
            }
          >
            <ResponsiveContainer width="100%" height={210}>
              <LineChart
                data={trend}
                margin={{ top: 4, right: 8, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 9 }}
                  tickFormatter={(v) => v.slice(5)}
                />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke={C.brand}
                  strokeWidth={2}
                  dot={false}
                  name="Total"
                />
                <Line
                  type="monotone"
                  dataKey="done"
                  stroke={C.success}
                  strokeWidth={2}
                  dot={false}
                  name="Done"
                />
                <Line
                  type="monotone"
                  dataKey="pending"
                  stroke={C.warn}
                  strokeWidth={1.5}
                  dot={false}
                  strokeDasharray="4 2"
                  name="Pending"
                />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card
            size="small"
            style={CARD_STYLE}
            title={<Text strong>Status Breakdown</Text>}
          >
            <Flex justify="center">
              <PieChart width={170} height={170}>
                <Pie
                  data={pieData}
                  cx={85}
                  cy={85}
                  innerRadius={46}
                  outerRadius={75}
                  dataKey="value"
                  paddingAngle={3}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </Flex>
            <div style={{ marginTop: 6 }}>
              {pieData.map((d, i) => (
                <Flex
                  key={d.name}
                  justify="space-between"
                  align="center"
                  style={{ marginBottom: 4 }}
                >
                  <Flex align="center" gap={6}>
                    <div
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        background: PIE_COLORS[i],
                      }}
                    />
                    <Text style={{ fontSize: 12 }}>{d.name}</Text>
                  </Flex>
                  <Text strong style={{ fontSize: 12, color: PIE_COLORS[i] }}>
                    {d.value}
                  </Text>
                </Flex>
              ))}
            </div>
          </Card>
        </Col>
      </Row>

      {/* Category chart + table */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={14}>
          <Card
            size="small"
            style={CARD_STYLE}
            title={<Text strong>By Product Category</Text>}
          >
            <ResponsiveContainer width="100%" height={200}>
              <BarChart
                data={byCategory.slice(0, 8)}
                barSize={14}
                barGap={4}
                margin={{ left: -10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis
                  dataKey="categoryName"
                  tick={{ fontSize: 9 }}
                  tickFormatter={(v) =>
                    v.length > 10 ? v.slice(0, 10) + "…" : v
                  }
                />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="total"
                  fill={`${C.brand}80`}
                  radius={[4, 4, 0, 0]}
                  name="Total"
                />
                <Bar
                  dataKey="done"
                  fill={C.success}
                  radius={[4, 4, 0, 0]}
                  name="Done"
                />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card
            size="small"
            style={CARD_STYLE}
            title={<Text strong>Category Stats</Text>}
          >
            <Table
              dataSource={byCategory}
              columns={catCols}
              rowKey="categoryId"
              size="small"
              scroll={{ x: 380, y: 260 }}
              pagination={false}
            />
          </Card>
        </Col>
      </Row>

      {/* Top Techs + Top Customers */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}>
          <Card
            size="small"
            style={CARD_STYLE}
            title={
              <Space>
                <TrophyOutlined style={{ color: "#faad14" }} />
                <Text strong>Top Technicians</Text>
              </Space>
            }
          >
            <Table
              dataSource={topTech}
              columns={topTechCols}
              rowKey="technicianId"
              size="small"
              pagination={false}
              scroll={{ x: 360, y: 280 }}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            size="small"
            style={CARD_STYLE}
            title={
              <Space>
                <ShopOutlined style={{ color: C.sky }} />
                <Text strong>Top Customers by Volume</Text>
              </Space>
            }
          >
            <Table
              dataSource={topCust}
              columns={topCustCols}
              rowKey="customerId"
              size="small"
              pagination={false}
              scroll={{ x: 360, y: 280 }}
            />
          </Card>
        </Col>
      </Row>

      {/* City breakdown */}
      <Card
        size="small"
        style={CARD_STYLE}
        title={
          <Space>
            <EnvironmentOutlined style={{ color: C.purple }} />
            <Text strong>City Breakdown</Text>
          </Space>
        }
      >
        <Table
          dataSource={byCity}
          columns={cityCols}
          rowKey="city"
          size="small"
          pagination={false}
          scroll={{ x: 460 }}
        />
      </Card>
    </Space>
  );
}

// ─── Column definitions (defined once, outside render) ────────────────────────
function techListCols(onDrill) {
  return [
    {
      title: "Technician",
      key: "tech",
      fixed: "left",
      render: (_, r) => (
        <Flex gap={10} align="center">
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: `${C.brand}18`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: 13,
              color: C.brand,
              flexShrink: 0,
            }}
          >
            {r.initials}
          </div>
          <div>
            <Text strong style={{ fontSize: 13 }}>
              {r.fullName}
            </Text>
            <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
              {r.city} · {r.techId}
            </Text>
          </div>
        </Flex>
      ),
    },
    {
      title: "Total",
      dataIndex: ["tickets", "total"],
      width: 62,
      align: "center",
      render: fmt,
    },
    {
      title: "Pending",
      dataIndex: ["tickets", "pending"],
      width: 72,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="orange">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Partial",
      dataIndex: ["tickets", "partialDone"],
      width: 72,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="purple">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Done",
      dataIndex: ["tickets", "done"],
      width: 62,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="green">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Rate",
      dataIndex: ["tickets", "completionRate"],
      width: 120,
      render: (v) => <CompletionBar rate={v} />,
    },
    {
      title: "Days",
      dataIndex: "daysWorked",
      width: 60,
      align: "center",
      render: (v) => <Text style={{ fontSize: 11 }}>{v}d</Text>,
    },
    {
      title: "",
      key: "action",
      width: 80,
      fixed: "right",
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            onDrill(r.technicianId);
          }}
        >
          Detail
        </Button>
      ),
    },
  ];
}

const leaderCols = [
  {
    title: "#",
    dataIndex: "rank",
    width: 48,
    align: "center",
    render: (v) => <RankBadge rank={v} />,
  },
  {
    title: "Name",
    dataIndex: "fullName",
    render: (v, r) => (
      <div>
        <Text strong>{v}</Text>
        <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
          {r.city}
        </Text>
      </div>
    ),
  },
  {
    title: "Done",
    dataIndex: "done",
    width: 60,
    align: "center",
    render: (v) => (
      <Tag color="green" style={{ fontWeight: 700 }}>
        {v}
      </Tag>
    ),
  },
  { title: "Total", dataIndex: "totalCalls", width: 58, align: "center" },
  {
    title: "Rate",
    dataIndex: "completionRate",
    width: 110,
    render: (v) => <CompletionBar rate={v} />,
  },
  {
    title: "Days",
    dataIndex: "daysWorked",
    width: 50,
    align: "center",
    render: (v) => (
      <Text type="secondary" style={{ fontSize: 11 }}>
        {v}d
      </Text>
    ),
  },
  {
    title: "Avg h",
    dataIndex: "avgHoursWorked",
    width: 60,
    align: "center",
    render: (v) =>
      v != null ? (
        <Text style={{ fontSize: 11 }}>{v}h</Text>
      ) : (
        <Text type="secondary">—</Text>
      ),
  },
];

const timesheetCols = [
  { title: "Date", dataIndex: "date", width: 110 },
  {
    title: "Clock In",
    dataIndex: "clockIn",
    width: 100,
    render: (v) =>
      v ? (
        <Text style={{ fontSize: 12 }}>{dayjs(v).format("hh:mm A")}</Text>
      ) : (
        <Text type="secondary">—</Text>
      ),
  },
  {
    title: "Clock Out",
    dataIndex: "clockOut",
    width: 100,
    render: (v) =>
      v ? (
        <Text style={{ fontSize: 12 }}>{dayjs(v).format("hh:mm A")}</Text>
      ) : (
        <Text type="secondary">—</Text>
      ),
  },
  {
    title: "Hours",
    dataIndex: "hoursWorked",
    width: 80,
    align: "center",
    render: (v) =>
      v != null ? (
        <Tag color={v >= 8 ? "green" : v >= 6 ? "orange" : "red"}>{v}h</Tag>
      ) : (
        <Tag color="default">Absent</Tag>
      ),
  },
];

const recentTicketCols = [
  {
    title: "Ticket #",
    dataIndex: "ticketNo",
    width: 140,
    render: (v) => (
      <Text code style={{ fontSize: 11 }}>
        {v}
      </Text>
    ),
  },
  { title: "Issue", dataIndex: "issueBrief", ellipsis: true },
  { title: "Customer", dataIndex: "customerName", width: 140, ellipsis: true },
  {
    title: "Category",
    dataIndex: "productCategory",
    width: 120,
    render: (v) => <Tag>{v}</Tag>,
  },
  {
    title: "Status",
    dataIndex: "status",
    width: 90,
    render: (v) => <StatusTag s={v} />,
  },
  {
    title: "Priority",
    dataIndex: "priority",
    width: 78,
    render: (v) => <PriorityTag p={v} />,
  },
  {
    title: "Date",
    dataIndex: "createdAt",
    width: 100,
    render: (v) => (
      <Text style={{ fontSize: 11 }}>{dayjs(v).format("DD-MM-YYYY")}</Text>
    ),
  },
  {
    title: "Closed",
    dataIndex: "closedAt",
    width: 100,
    render: (v) =>
      v ? (
        <Text style={{ fontSize: 11 }}>
          {" "}
          {v ? dayjs(v).format("DD-MM-YYYY") : "—"}
        </Text>
      ) : (
        <Text type="secondary">—</Text>
      ),
  },
];

// ─── Customer list columns ────────────────────────────────────────────────────
function customerListCols(onDrill) {
  return [
    {
      title: "Customer",
      key: "customer",
      fixed: "left",
      render: (_, r) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>
            {r.companyName}
          </Text>
          <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
            {r.city} · {r.category}
          </Text>
        </div>
      ),
    },
    {
      title: "Total",
      dataIndex: ["tickets", "total"],
      width: 62,
      align: "center",
      render: fmt,
    },
    {
      title: "Pending",
      dataIndex: ["tickets", "pending"],
      width: 72,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="orange">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Partial",
      dataIndex: ["tickets", "partialDone"],
      width: 72,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="purple">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Done",
      dataIndex: ["tickets", "done"],
      width: 62,
      align: "center",
      render: (v) =>
        v > 0 ? <Tag color="green">{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Rate",
      dataIndex: ["tickets", "completionRate"],
      width: 120,
      render: (v) => <CompletionBar rate={v} />,
    },
    {
      title: "",
      key: "action",
      width: 80,
      fixed: "right",
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            onDrill(r.customerId);
          }}
        >
          Detail
        </Button>
      ),
    },
  ];
}

// Customer detail — technician breakdown columns
const techBreakdownCols = [
  {
    title: "Technician",
    dataIndex: "fullName",
    render: (v, r) => (
      <div>
        <Text strong style={{ fontSize: 13 }}>
          {v}
        </Text>
        <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
          {r.techId}
        </Text>
      </div>
    ),
  },
  {
    title: "Total",
    dataIndex: "total",
    width: 65,
    align: "center",
    render: fmt,
  },
  {
    title: "Done",
    dataIndex: "done",
    width: 60,
    align: "center",
    render: (v) => <Tag color="green">{v}</Tag>,
  },
  {
    title: "Rate",
    dataIndex: "completionRate",
    width: 110,
    render: (v) => <CompletionBar rate={v} />,
  },
];

// ─── Tech Detail Panel ────────────────────────────────────────────────────────
function TechnicianDetailPanel({ data, isFetching }) {
  if (!data) return <Empty />;
  const t = data.tickets;
  const ts = data.timesheetSummary;

  const catChartData = (data.ticketsByCategory ?? []).slice(0, 8).map((c) => ({
    name: c.category.length > 12 ? c.category.slice(0, 12) + "…" : c.category,
    Total: c.total,
    Done: c.done,
  }));

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card
        size="small"
        style={{ ...CARD_STYLE, borderLeft: `5px solid ${C.brand}` }}
      >
        <Flex gap={14} align="center" wrap="wrap">
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              background: `${C.brand}18`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 18,
              color: C.brand,
              flexShrink: 0,
            }}
          >
            {data.initials}
          </div>
          <div>
            <Flex gap={8} align="center">
              <Text strong style={{ fontSize: 18 }}>
                {data.fullName}
              </Text>
              <Tag
                color={data.isActive ? "success" : "error"}
                style={{ fontWeight: 700 }}
              >
                {data.isActive ? "Active" : "Inactive"}
              </Tag>
            </Flex>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {data.techId} · {data.city}
            </Text>
          </div>
        </Flex>
      </Card>

      <Row gutter={[12, 12]}>
        {[
          {
            icon: <FileTextOutlined />,
            label: "Total Tickets",
            value: fmt(t.total),
            color: C.brand,
          },
          {
            icon: <ClockCircleOutlined />,
            label: "Pending",
            value: fmt(t.pending),
            color: C.warn,
          },
          {
            icon: <SyncOutlined />,
            label: "Partial",
            value: fmt(t.partialDone),
            color: C.purple,
          },
          {
            icon: <CheckCircleOutlined />,
            label: "Done",
            value: fmt(t.done),
            color: C.success,
            sub: `${t.completionRate}% rate`,
          },
          {
            icon: <ClockCircleOutlined />,
            label: "Days Worked",
            value: ts?.daysPresent ?? 0,
            color: C.sky,
          },
          {
            icon: <ClockCircleOutlined />,
            label: "Total Hours",
            value: ts?.totalHours ?? 0,
            color: C.sky,
            suffix: "h",
          },
        ].map((k) => (
          <Col xs={12} sm={8} md={4} key={k.label}>
            <KpiCard {...k} />
          </Col>
        ))}
      </Row>

      {catChartData.length > 0 && (
        <Card
          size="small"
          style={CARD_STYLE}
          title={<Text strong>Tickets by Category</Text>}
        >
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={catChartData} barSize={14} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="Total"
                fill={`${C.brand}80`}
                radius={[3, 3, 0, 0]}
              />
              <Bar dataKey="Done" fill={C.success} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      <Card
        size="small"
        style={CARD_STYLE}
        title={
          <Space>
            <ClockCircleOutlined style={{ color: C.sky }} />
            <Text strong>Timesheet</Text>
            <Tag>{data.timesheet?.length ?? 0} days</Tag>
          </Space>
        }
      >
        <TimesheetPaginatedTable
          timesheet={data.timesheet ?? []}
          isFetching={isFetching}
        />
      </Card>

      <Card
        size="small"
        style={CARD_STYLE}
        title={
          <Space>
            <FileTextOutlined style={{ color: C.brand }} />
            <Text strong>Recent Tickets</Text>
            <Tag>{t.recentTickets?.length ?? 0}</Tag>
          </Space>
        }
      >
        <DataTable
          dataSource={t.recentTickets ?? []}
          columns={recentTicketCols}
          rowKey="id"
          loading={isFetching}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 10, showTotal: (n) => `${n} tickets` }}
        />
      </Card>

      <Card
        size="small"
        style={CARD_STYLE}
        title={
          <Space>
            <TrophyOutlined style={{ color: "#faad14" }} />
            <Text strong>Leaderboard (this period)</Text>
          </Space>
        }
      >
        <DataTable
          dataSource={data.leaderboard ?? []}
          columns={leaderCols}
          rowKey="technicianId"
          loading={isFetching}
          pagination={{ pageSize: 10 }}
          rowClassName={(r) =>
            r.technicianId === data.technicianId ? "ant-table-row-selected" : ""
          }
          scroll={{ x: 600 }}
        />
      </Card>
    </Space>
  );
}

function TimesheetPaginatedTable({ timesheet, isFetching }) {
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(15);
  const total = timesheet.length;

  const pagedData = React.useMemo(
    () => timesheet.slice((page - 1) * pageSize, page * pageSize),
    [timesheet, page, pageSize],
  );

  return (
    <DataTable
      dataSource={pagedData}
      columns={timesheetCols}
      rowKey="date"
      loading={isFetching}
      scroll={{ x: 400 }}
      pagination={{
        current: page,
        pageSize,
        total,
        showTotal: (n, range) => `${range[0]}-${range[1]} of ${n} days`,
        onChange: (p, ps) => {
          setPage(p);
          setPageSize(ps);
        },
        pageSizeOptions: ["10", "15", "20", "50", "100"],
        showSizeChanger: true,
      }}
    />
  );
}
// ─── Customer Detail Panel ────────────────────────────────────────────────────
function CustomerDetailPanel({ data, isFetching }) {
  if (!data) return <Empty />;
  const t = data.tickets;

  const catChartData = (data.ticketsByCategory ?? []).slice(0, 8).map((c) => ({
    name: c.category.length > 12 ? c.category.slice(0, 12) + "…" : c.category,
    Total: c.total,
    Done: c.done,
  }));

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card
        size="small"
        style={{ ...CARD_STYLE, borderLeft: `5px solid ${C.sky}` }}
      >
        <Flex gap={14} align="center" wrap="wrap">
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              background: `${C.sky}18`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 18,
              color: C.sky,
              flexShrink: 0,
            }}
          >
            <ShopOutlined />
          </div>
          <div>
            <Flex gap={8} align="center">
              <Text strong style={{ fontSize: 18 }}>
                {data.companyName}
              </Text>
              <Tag
                color={data.isActive ? "success" : "error"}
                style={{ fontWeight: 700 }}
              >
                {data.isActive ? "Active" : "Inactive"}
              </Tag>
            </Flex>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {data.city} · {data.category}
            </Text>
          </div>
        </Flex>
      </Card>

      <Row gutter={[12, 12]}>
        {[
          {
            icon: <FileTextOutlined />,
            label: "Total Tickets",
            value: fmt(t.total),
            color: C.brand,
          },
          {
            icon: <ClockCircleOutlined />,
            label: "Pending",
            value: fmt(t.pending),
            color: C.warn,
          },
          {
            icon: <SyncOutlined />,
            label: "Partial",
            value: fmt(t.partialDone),
            color: C.purple,
          },
          {
            icon: <CheckCircleOutlined />,
            label: "Done",
            value: fmt(t.done),
            color: C.success,
            sub: `${t.completionRate}% rate`,
          },
        ].map((k) => (
          <Col xs={12} sm={6} key={k.label}>
            <KpiCard {...k} />
          </Col>
        ))}
      </Row>

      {catChartData.length > 0 && (
        <Card
          size="small"
          style={CARD_STYLE}
          title={<Text strong>Tickets by Category</Text>}
        >
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={catChartData} barSize={14} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="Total"
                fill={`${C.brand}80`}
                radius={[3, 3, 0, 0]}
              />
              <Bar dataKey="Done" fill={C.success} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      <Card
        size="small"
        style={CARD_STYLE}
        title={
          <Space>
            <UserOutlined style={{ color: C.brand }} />
            <Text strong>Technician Breakdown</Text>
          </Space>
        }
      >
        <DataTable
          dataSource={data.technicianBreakdown ?? []}
          columns={techBreakdownCols}
          rowKey="technicianId"
          loading={isFetching}
          scroll={{ x: 420 }}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      <Card
        size="small"
        style={CARD_STYLE}
        title={
          <Space>
            <FileTextOutlined style={{ color: C.brand }} />
            <Text strong>Recent Tickets</Text>
            <Tag>{t.recentTickets?.length ?? 0}</Tag>
          </Space>
        }
      >
        <DataTable
          dataSource={t.recentTickets ?? []}
          columns={recentTicketCols}
          rowKey="id"
          loading={isFetching}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 10, showTotal: (n) => `${n} tickets` }}
        />
      </Card>
    </Space>
  );
}

// ─── Technician Report Panel ──────────────────────────────────────────────────
function TechReportPanel({ preset, from, to }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [drillId, setDrillId] = useState(null);
  const [showDay10, setShowDay10] = useState(false);

  const params = useMemo(() => {
    const base = from && to ? { from, to } : { preset };
    return {
      ...base,
      ...(search && { search }),
      page,
      limit: 20,
      ...(drillId && { technicianId: drillId }),
      ...(showDay10 && { date: compute10thDate(preset) }),
    };
  }, [preset, from, to, search, page, drillId, showDay10]);

  const { data: res, isLoading, isFetching } = useGetTechReportQuery(params);
  const result = res?.data;

  const handleBack = () => {
    setDrillId(null);
    setPage(1);
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Flex align="center" gap={12} wrap="wrap">
        {!drillId && (
          <Input
            prefix={<SearchOutlined style={{ color: "#cbd5e1" }} />}
            placeholder="Name / city / ID"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            allowClear
            style={{ width: 220 }}
          />
        )}
        <Checkbox
          checked={showDay10}
          onChange={(e) => setShowDay10(e.target.checked)}
          style={{ marginLeft: 8 }}
        >
          Show only 10th
        </Checkbox>
        {drillId && (
          <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
            Back to List
          </Button>
        )}
        {isFetching && !isLoading && <Spin size="small" />}
      </Flex>

      {isLoading ? (
        <Flex justify="center" style={{ padding: 60 }}>
          <Spin size="large" />
        </Flex>
      ) : result?.type === "detail" ? (
        <TechnicianDetailPanel data={result.data} isFetching={isFetching} />
      ) : result?.type === "list" ? (
        <Tabs
          type="card"
          defaultActiveKey="list"
          items={[
            {
              key: "list",
              label: (
                <Space>
                  <UserOutlined />
                  Technicians
                  <Badge
                    count={result.summary?.meta?.total ?? 0}
                    color={C.brand}
                    size="small"
                  />
                </Space>
              ),
              children: (
                <DataTable
                  dataSource={result.summary?.data ?? []}
                  columns={techListCols((id) => setDrillId(id))}
                  rowKey="technicianId"
                  loading={isFetching}
                  scroll={{ x: 900 }}
                  bordered
                  meta={result.summary?.meta}
                  // FIX: Ant Design Table onChange passes (pagination, filters, sorter)
                  // — extract .current for the actual page number
                  onChange={(pagination) => setPage(pagination.current ?? 1)}
                  onRow={(r) => ({
                    onClick: () => setDrillId(r.technicianId),
                    style: { cursor: "pointer" },
                  })}
                />
              ),
            },
            {
              key: "leaderboard",
              label: (
                <Space>
                  <TrophyOutlined />
                  Leaderboard
                </Space>
              ),
              children: (
                <DataTable
                  dataSource={result.leaderboard ?? []}
                  columns={[
                    ...leaderCols,
                    {
                      title: "",
                      key: "action",
                      width: 70,
                      render: (_, r) => (
                        <Button
                          type="link"
                          size="small"
                          onClick={() => setDrillId(r.technicianId)}
                        >
                          Detail
                        </Button>
                      ),
                    },
                  ]}
                  rowKey="technicianId"
                  loading={isFetching}
                  scroll={{ x: 650 }}
                  pagination={{ pageSize: 20 }}
                />
              ),
            },
          ]}
        />
      ) : (
        <Empty description="No data" />
      )}
    </Space>
  );
}

// ─── Customer Report Panel ────────────────────────────────────────────────────
function CustomerReportPanel({ preset, from, to }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [drillId, setDrillId] = useState(null);

  const params = useMemo(() => {
    const base = from && to ? { from, to } : { preset };
    return {
      ...base,
      ...(search && { search }),
      page,
      limit: 20,
      ...(drillId && { customerId: drillId }),
    };
  }, [preset, from, to, search, page, drillId]);

  const {
    data: res,
    isLoading,
    isFetching,
  } = useGetCustomerReportQuery(params);
  const result = res?.data;

  const handleBack = () => {
    setDrillId(null);
    setPage(1);
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Flex align="center" gap={12} wrap="wrap">
        {!drillId && (
          <Input
            prefix={<SearchOutlined style={{ color: "#cbd5e1" }} />}
            placeholder="Company name / city"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            allowClear
            style={{ width: 240 }}
          />
        )}
        {drillId && (
          <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
            Back to List
          </Button>
        )}
        {isFetching && !isLoading && <Spin size="small" />}
      </Flex>

      {isLoading ? (
        <Flex justify="center" style={{ padding: 60 }}>
          <Spin size="large" />
        </Flex>
      ) : result?.type === "detail" ? (
        <CustomerDetailPanel data={result.data} isFetching={isFetching} />
      ) : result?.type === "list" ? (
        <>
          {/* Totals row */}
          <Row gutter={[12, 12]}>
            {[
              {
                label: "Total",
                value: fmt(result.totals?.total),
                color: C.brand,
              },
              {
                label: "Pending",
                value: fmt(result.totals?.pending),
                color: C.warn,
              },
              {
                label: "Partial",
                value: fmt(result.totals?.partialDone),
                color: C.purple,
              },
              {
                label: "Done",
                value: fmt(result.totals?.done),
                color: C.success,
              },
              {
                label: "Rate",
                value: `${result.totals?.completionRate ?? 0}%`,
                color: "#e11d48",
              },
            ].map((k) => (
              <Col xs={12} sm={8} md={4} key={k.label}>
                <Card size="small" style={CARD_STYLE}>
                  <Text
                    type="secondary"
                    style={{ fontSize: 11, display: "block" }}
                  >
                    {k.label}
                  </Text>
                  <Text strong style={{ fontSize: 20, color: k.color }}>
                    {k.value}
                  </Text>
                </Card>
              </Col>
            ))}
          </Row>
          <DataTable
            dataSource={result.data ?? []}
            columns={customerListCols((id) => setDrillId(id))}
            rowKey="customerId"
            loading={isFetching}
            scroll={{ x: 900 }}
            bordered
            meta={result.meta}
            onChange={(pagination) => setPage(pagination.current ?? 1)}
            onRow={(r) => ({
              onClick: () => setDrillId(r.customerId),
              style: { cursor: "pointer" },
            })}
          />
        </>
      ) : (
        <Empty description="No data" />
      )}
    </Space>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function SuperAdminReports() {
  const [preset, setPreset] = useState("this_month");
  const [activeTab, setActiveTab] = useState("overview");

  const [dateRange, setDateRange] = useState(null); // [dayjs, dayjs]

  // Convert dayjs range to ISO string for API
  const from = dateRange?.[0]?.startOf("day").toISOString();
  const to = dateRange?.[1]?.endOf("day").toISOString();
  // If preset changes, clear date range
  const handlePresetChange = (val) => {
    setPreset(val);
    setDateRange(null);
  };

  // If user picks a range, clear preset (or keep both, but range takes priority)
  const handleRangeChange = (range) => {
    if (range && range[0] && range[1]) {
      setDateRange(range);
    } else {
      setDateRange(null);
    }
  };

  const tabItems = [
    {
      key: "overview",
      label: (
        <Space>
          <BarChartOutlined />
          Overview
        </Space>
      ),
      children: <OverviewPanel preset={preset} from={from} to={to} />,
    },
    {
      key: "technicians",
      label: (
        <Space>
          <UserOutlined />
          Technician Report
        </Space>
      ),
      children: <TechReportPanel preset={preset} from={from} to={to} />,
    },
    {
      key: "customers",
      label: (
        <Space>
          <ShopOutlined />
          Customer Report
        </Space>
      ),
      children: <CustomerReportPanel preset={preset} from={from} to={to} />,
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Reports & Performance"
        subtitle="Cross-entity analytics dashboard"
        backPath="/super-admin/home"
        extra={
          <Flex align="center" gap={10}>
            <Select
              value={preset}
              onChange={handlePresetChange}
              options={PRESET_OPTIONS}
              style={{ width: 155 }}
            />
            <DatePicker.RangePicker
              value={dateRange}
              onChange={handleRangeChange}
              allowClear
              style={{ width: 260 }}
              format="YYYY-MM-DD"
              disabledDate={(current) => current && current > dayjs()}
              placeholder={["From date", "To date"]}
            />
          </Flex>
        }
      >
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          size="large"
          style={{ marginTop: -8 }}
          items={tabItems}
        />
      </PageShell>
    </AppLayout>
  );
}
