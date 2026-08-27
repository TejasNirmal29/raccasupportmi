import React, { useMemo } from "react";
import { Button, Card, Col, Empty, Flex, Row, Table, Typography } from "antd";
import {
  FileTextOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DollarOutlined,
  PercentageOutlined,
  SwapOutlined,
  AuditOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

import {
  useGetQuotationStatsQuery,
  useListQuotationsQuery,
} from "@redux/api/quotationApi";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import { useBranch } from "@contexts/BranchContext";
import QuotationLayout from "../QuotationLayout";
import {
  QuotationPageHero,
  QuotationKpiCard,
  QuotationStatusBadge,
  QuotationListSkeleton,
  getRecentDownloads,
  Q,
  formatInr,
} from "../design";
import { formatQuotationStatusLabel } from "../quotationUtils";

const { Text } = Typography;
const PIE_COLORS = [Q.brand, Q.sky, Q.success, Q.danger, Q.warn, Q.purple];

/** Map API stats shape → dashboard KPIs / charts. */
function useDashboardStats(raw) {
  return useMemo(() => {
    const counts = raw?.countsByStatus ?? {};
    const total = Object.values(counts).reduce(
      (sum, n) => sum + (Number(n) || 0),
      0,
    );
    const statusDistribution = Object.entries(counts)
      .filter(([, n]) => Number(n) > 0)
      .map(([status, count]) => ({
        status: formatQuotationStatusLabel(status),
        count: Number(count) || 0,
      }));
    return {
      total,
      draft: counts.DRAFT ?? 0,
      sent: counts.SENT ?? 0,
      accepted: counts.ACCEPTED ?? 0,
      expired: counts.EXPIRED ?? 0,
      converted: counts.CONVERTED ?? 0,
      totalRevenue: raw?.totalRevenue ?? 0,
      pendingApproval: raw?.pendingApproval ?? 0,
      conversionRate: raw?.conversionRate ?? 0,
      statusDistribution,
      monthly: raw?.monthlyBreakdown ?? [],
      topCustomers: raw?.topCustomers ?? [],
    };
  }, [raw]);
}

export default function QuotationDashboard() {
  const navigate = useNavigate();
  const perms = useQuotationPermissions();
  const { branchQueryParam, membershipError } = useBranch();
  const { data: statsRes, isFetching: statsLoading } = useGetQuotationStatsQuery(
    { branchId: branchQueryParam },
    { skip: branchQueryParam === undefined || membershipError },
  );
  const { data: recentRes, isFetching: listLoading } = useListQuotationsQuery(
    { page: 1, limit: 5, branchId: branchQueryParam },
    { skip: branchQueryParam === undefined || membershipError },
  );

  const stats = useDashboardStats(statsRes?.data);
  const recent = recentRes?.data?.data ?? [];
  const downloads = getRecentDownloads();

  const kpiRow = (
    <Row gutter={[12, 12]}>
      {[
        { label: "Total", value: stats.total, color: Q.brand, icon: <FileTextOutlined /> },
        { label: "Draft", value: stats.draft, color: Q.muted, icon: <FileTextOutlined /> },
        { label: "Completed", value: stats.sent, color: Q.success, icon: <CheckCircleOutlined /> },
        { label: "Approved", value: stats.accepted, color: Q.success, icon: <CheckCircleOutlined /> },
        { label: "Expired", value: stats.expired, color: Q.warn, icon: <ClockCircleOutlined /> },
        { label: "Converted", value: stats.converted, color: Q.purple, icon: <SwapOutlined /> },
        {
          label: "Revenue",
          value: stats.totalRevenue,
          color: Q.brand,
          format: "currency",
          icon: <DollarOutlined />,
        },
        { label: "Pending Approval", value: stats.pendingApproval, color: Q.warn, icon: <AuditOutlined /> },
        {
          label: "Conversion Rate",
          value: stats.conversionRate,
          color: Q.success,
          format: "percent",
          icon: <PercentageOutlined />,
        },
      ].map((k) => (
        <Col xs={12} sm={8} md={6} lg={4} key={k.label}>
          <QuotationKpiCard {...k} />
        </Col>
      ))}
    </Row>
  );

  const statusData = stats.statusDistribution;
  const monthlyData = stats.monthly;

  return (
    <QuotationLayout
      title="Quotes"
      subtitle="Dashboard overview"
    >
      <QuotationPageHero
        title="Quotes Dashboard"
        subtitle="Track pipeline, revenue, and recent activity"
        breadcrumbs={["Sales", "Quotes", "Dashboard"]}
        kpiStrip={!statsLoading ? kpiRow : null}
        extra={
          <Flex gap={8} wrap="wrap">
            {perms.canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate("/super-admin/quotations/create")}
                style={{ background: Q.brand }}
              >
                Create Quotation
              </Button>
            )}
          </Flex>
        }
      />

      {membershipError ? (
        <Card style={{ borderRadius: Q.radius }}>
          <Empty description="No branch assigned. Contact an admin." />
        </Card>
      ) : statsLoading ? (
        <QuotationListSkeleton rows={4} />
      ) : (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={14}>
            <Card title="Monthly revenue quotes" style={{ borderRadius: Q.radius }}>
              {monthlyData.length === 0 ? (
                <Empty description="No accepted/converted months yet" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={monthlyData}>
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" fill={Q.brand} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card title="Status Distribution" style={{ borderRadius: Q.radius }}>
              {statusData.length === 0 ? (
                <Empty description="No quotations yet" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {statusData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Card>
          </Col>
          <Col xs={24}>
            <Card title="Revenue Trend" style={{ borderRadius: Q.radius }}>
              {monthlyData.length === 0 ? (
                <Empty description="No revenue months yet" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={monthlyData}>
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip formatter={(v) => formatInr(v)} />
                    <Line type="monotone" dataKey="revenue" stroke={Q.purple} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </Card>
          </Col>
          <Col xs={24} lg={14}>
            <Card title="Recent Quotations" style={{ borderRadius: Q.radius }}>
              {listLoading ? (
                <QuotationListSkeleton rows={3} />
              ) : (
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={recent}
                  columns={[
                    {
                      title: "Quote No",
                      dataIndex: "quoteNo",
                      render: (v, row) => (
                        <Button type="link" onClick={() => navigate(`/super-admin/quotations/${row.id}`)}>
                          {v}
                        </Button>
                      ),
                    },
                    { title: "Customer", render: (_, r) => r.customer?.companyName },
                    {
                      title: "Status",
                      dataIndex: "status",
                      render: (s) => <QuotationStatusBadge status={s} />,
                    },
                    {
                      title: "Total",
                      dataIndex: "grandTotal",
                      align: "right",
                      render: formatInr,
                    },
                  ]}
                />
              )}
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card title="Recent Downloads" style={{ borderRadius: Q.radius }}>
              {downloads.length === 0 ? (
                <Text type="secondary">No downloads yet</Text>
              ) : (
                downloads.slice(0, 5).map((d, i) => (
                  <Flex key={i} justify="space-between" style={{ marginBottom: 8 }}>
                    <Text>{d.filename}</Text>
                    <Text type="secondary">{dayjs(d.at).format("DD MMM HH:mm")}</Text>
                  </Flex>
                ))
              )}
            </Card>
            <Card title="Top Customers" style={{ borderRadius: Q.radius, marginTop: 16 }}>
              {(stats.topCustomers ?? []).length === 0 ? (
                <Text type="secondary">No converted revenue yet</Text>
              ) : (
                stats.topCustomers.map((c) => (
                  <Flex key={c.customerId} justify="space-between" style={{ marginBottom: 8 }}>
                    <Text>{c.companyName}</Text>
                    <Text strong>{formatInr(c.revenue)}</Text>
                  </Flex>
                ))
              )}
            </Card>
          </Col>
        </Row>
      )}
    </QuotationLayout>
  );
}
