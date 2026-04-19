// src/pages/technician/MyReport.jsx
import React, { useState, useMemo } from "react";
import {
  Row,
  Col,
  Card,
  Space,
  Select,
  Typography,
  Flex,
  Spin,
  Empty,
  Tag,
  Table,
  Progress,
  Statistic,
  Divider,
} from "antd";
import {
  ClockCircleOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  FileTextOutlined,
  CalendarOutlined,
  FireOutlined,
} from "@ant-design/icons";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useGetMyReportQuery } from "@redux/api/reportApi.js";
import {
  PRESET_OPTIONS,
  StatusTag,
  PriorityTag,
} from "@views/SuperAdmin/ReportsAndPerformance/Shared";

const { Text, Title } = Typography;

const C = {
  brand: "#701a40",
  success: "#15803d",
  warn: "#d97706",
  danger: "#dc2626",
  purple: "#7c3aed",
  sky: "#0284c7",
  border: "#e2e8f0",
};

function StatCard({ icon, label, value, color = C.brand, suffix = "", sub }) {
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
        <Flex gap={12} align="flex-start">
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              flexShrink: 0,
              background: `${color}15`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 17,
              color,
            }}
          >
            {icon}
          </div>
          <div>
            <Text
              type="secondary"
              style={{ fontSize: 11, display: "block", marginBottom: 2 }}
            >
              {label}
            </Text>
            <Flex align="baseline" gap={4}>
              <Text strong style={{ fontSize: 22, lineHeight: 1.1, color }}>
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

const recentCols = [
  {
    title: "Ticket #",
    dataIndex: "ticketNo",
    width: 130,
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
    render: (v) => <Tag style={{ fontSize: 11 }}>{v}</Tag>,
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
    width: 80,
    render: (v) => <PriorityTag p={v} />,
  },
  {
    title: "Date",
    dataIndex: "createdAt",
    width: 95,
    render: (v) => (
      <Text style={{ fontSize: 11 }}>
        {new Date(v).toLocaleDateString("en-IN")}
      </Text>
    ),
  },
  {
    title: "Closed",
    dataIndex: "closedAt",
    width: 95,
    render: (v) =>
      v ? (
        <Text style={{ fontSize: 11 }}>
          {new Date(v).toLocaleDateString("en-IN")}
        </Text>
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
        <Text style={{ fontSize: 12 }}>
          {new Date(v).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </Text>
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
        <Text style={{ fontSize: 12 }}>
          {new Date(v).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </Text>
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

export default function TechMyReport() {
  const [preset, setPreset] = useState("this_month");
  const { data: res, isLoading, isFetching } = useGetMyReportQuery({ preset });

  const d = res?.data?.type === "detail" ? res.data.data : null;
  const t = d?.tickets;
  const ts = d?.timesheetSummary;

  const catChartData = (d?.ticketsByCategory ?? []).slice(0, 8).map((c) => ({
    name: c.category.length > 13 ? c.category.slice(0, 13) + "…" : c.category,
    Total: c.total,
    Done: c.done,
  }));

  return (
    <AppLayout>
      <PageShell
        title="My Performance Report"
        subtitle="Your ticket handling performance and timesheet summary"
        backPath="/technician/home"
      >
        {/* Filter */}
        <Card
          size="small"
          style={{
            borderRadius: 12,
            marginBottom: 16,
            border: `1px solid ${C.border}`,
          }}
        >
          <Flex align="center" gap={12} wrap="wrap" justify="space-between">
            <Flex align="center" gap={10}>
              <CalendarOutlined style={{ color: C.brand }} />
              <Select
                value={preset}
                onChange={setPreset}
                options={PRESET_OPTIONS}
                style={{ width: 155 }}
              />
            </Flex>
            {isFetching && !isLoading && <Spin size="small" />}
          </Flex>
        </Card>

        {isLoading ? (
          <Flex justify="center" style={{ padding: 80 }}>
            <Spin size="large" />
          </Flex>
        ) : !d ? (
          <Empty description="No report data" />
        ) : (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            {/* Header identity card */}
            <Card
              style={{
                borderRadius: 14,
                border: `1px solid ${C.border}`,
                borderLeft: `5px solid ${C.brand}`,
              }}
              size="small"
            >
              <Flex gap={14} align="center" wrap="wrap" justify="space-between">
                <Flex gap={14} align="center">
                  <div
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 12,
                      background: `${C.brand}15`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 800,
                      fontSize: 20,
                      color: C.brand,
                      flexShrink: 0,
                    }}
                  >
                    {d.initials}
                  </div>
                  <div>
                    <Title level={5} style={{ margin: 0 }}>
                      {d.fullName}
                    </Title>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {d.techId} · {d.city}
                    </Text>
                  </div>
                </Flex>
                <Tag
                  color={d.isActive ? "success" : "error"}
                  style={{ fontWeight: 700, fontSize: 12 }}
                >
                  {d.isActive ? "Active" : "Inactive"}
                </Tag>
              </Flex>
            </Card>

            {/* KPIs */}
            <Row gutter={[12, 12]}>
              {[
                {
                  icon: <FileTextOutlined />,
                  label: "Total Tickets",
                  value: t?.total,
                  color: C.brand,
                },
                {
                  icon: <ClockCircleOutlined />,
                  label: "Pending",
                  value: t?.pending,
                  color: C.warn,
                },
                {
                  icon: <SyncOutlined />,
                  label: "In Progress",
                  value: t?.partialDone,
                  color: C.purple,
                },
                {
                  icon: <CheckCircleOutlined />,
                  label: "Completed",
                  value: t?.done,
                  color: C.success,
                  sub: `${t?.completionRate ?? 0}% completion rate`,
                },
                {
                  icon: <CalendarOutlined />,
                  label: "Days Present",
                  value: ts?.daysPresent,
                  color: C.sky,
                },
                {
                  icon: <FireOutlined />,
                  label: "Total Hours",
                  value: ts?.totalHours,
                  color: "#e11d48",
                  suffix: "h",
                  sub: ts?.avgHoursPerDay
                    ? `${ts.avgHoursPerDay}h avg/day`
                    : "",
                },
              ].map((k) => (
                <Col xs={12} sm={8} md={4} key={k.label}>
                  <StatCard {...k} />
                </Col>
              ))}
            </Row>

            {/* Completion progress */}
            <Card
              size="small"
              style={{ borderRadius: 14, border: `1px solid ${C.border}` }}
            >
              <Flex align="center" gap={12} wrap="wrap">
                <Text strong style={{ minWidth: 120 }}>
                  Completion Rate
                </Text>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <Progress
                    percent={t?.completionRate ?? 0}
                    strokeColor={
                      (t?.completionRate ?? 0) >= 75
                        ? C.success
                        : (t?.completionRate ?? 0) >= 40
                          ? C.warn
                          : C.danger
                    }
                    size={["100%", 12]}
                  />
                </div>
                <Text strong style={{ fontSize: 18, color: C.brand }}>
                  {t?.completionRate ?? 0}%
                </Text>
              </Flex>
            </Card>

            {/* Category chart */}
            {catChartData.length > 0 && (
              <Card
                size="small"
                style={{ borderRadius: 14, border: `1px solid ${C.border}` }}
                title={<Text strong>Tickets by Category</Text>}
              >
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={catChartData} barSize={14} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="Total"
                      fill={`${C.brand}80`}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Done"
                      fill={C.success}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* Recent tickets */}
            <Card
              size="small"
              style={{ borderRadius: 14, border: `1px solid ${C.border}` }}
              title={
                <Space>
                  <FileTextOutlined style={{ color: C.brand }} />
                  <Text strong>Recent Tickets</Text>
                  <Tag>{t?.recentTickets?.length ?? 0}</Tag>
                </Space>
              }
            >
              <Table
                dataSource={t?.recentTickets ?? []}
                columns={recentCols}
                rowKey="id"
                size="small"
                scroll={{ x: 900 }}
                pagination={{
                  pageSize: 10,
                  showTotal: (n) => `${n} tickets`,
                  size: "small",
                }}
              />
            </Card>

            {/* Timesheet */}
            <Card
              size="small"
              style={{ borderRadius: 14, border: `1px solid ${C.border}` }}
              title={
                <Space>
                  <ClockCircleOutlined style={{ color: C.sky }} />
                  <Text strong>Timesheet</Text>
                  <Tag>{d.timesheet?.length ?? 0} days</Tag>
                </Space>
              }
            >
              <Table
                dataSource={d.timesheet ?? []}
                columns={timesheetCols}
                rowKey="date"
                size="small"
                scroll={{ x: 400 }}
                pagination={{
                  pageSize: 15,
                  showTotal: (n) => `${n} days`,
                  size: "small",
                }}
              />
            </Card>
          </Space>
        )}
      </PageShell>
    </AppLayout>
  );
}
