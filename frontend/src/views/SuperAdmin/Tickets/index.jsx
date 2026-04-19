import React, { useState, useMemo, Suspense } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Space,
  Tag,
  DatePicker,
  Tooltip,
  Spin,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  UserAddOutlined,
  CheckCircleOutlined,
  ClearOutlined,
  SyncOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useListTicketsQuery } from "@redux/api/ticketApi";
import Helpers from "@helpers/common";

// New modals
const AssignTechnicianModal = React.lazy(
  () => import("./AssignTechnicianModal"),
);
const CloseTicketModal = React.lazy(
  () => import("@components/CloseTicketModal"),
);
const PartialDoneModal = React.lazy(
  () => import("@components/PartialDoneModal"),
);

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "#701a40";

const EllipsisText = ({ text, strong }) => (
  <Tooltip title={text}>
    <Text strong={strong} ellipsis style={{ display: "block" }}>
      {text || "-"}
    </Text>
  </Tooltip>
);

const STATUS_MAP = {
  PENDING: { color: "orange", text: "Pending", icon: <ClockCircleOutlined /> },
  PARTIAL_DONE: {
    color: "cyan",
    text: "Partial Done",
    icon: <SyncOutlined spin />,
  },
  DONE: { color: "green", text: "Done", icon: <CheckCircleOutlined /> },
};

export default function AdminTicketList() {
  const navigate = useNavigate();

  const [assignTarget, setAssignTarget] = useState(null);
  const [closeTarget, setCloseTarget] = useState(null);
  const [partialTarget, setPartialTarget] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [filters, setFilters] = useState({});
  const [dateRange, setDateRange] = useState([]);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: filters.status?.[0],
      priority: filters.priority?.[0],
      fromDate: dateRange?.[0] || undefined,
      toDate: dateRange?.[1] || undefined,
    }),
    [page, limit, debouncedSearch, filters, dateRange],
  );

  const { data: response, isFetching, refetch } = useListTicketsQuery(params);

  const resetFilters = () => {
    setSearch("");
    setDateRange([]);
    setFilters({});
    setPage(1);
  };

  const columns = useMemo(
    () => [
      {
        title: "Ticket No",
        dataIndex: "ticketNo",
        width: 140,
        render: (t) => (
          <Text strong style={{ color: BRAND }}>
            {t}
          </Text>
        ),
      },
      {
        title: "Date",
        dataIndex: "createdAt",
        width: 110,
        render: (d) => <Text>{Helpers.formatDate(d)}</Text>,
      },
      {
        title: "Customer",
        dataIndex: ["customer", "companyName"],
        render: (t) => <EllipsisText text={t} strong />,
      },
      {
        title: "Issue",
        dataIndex: "issueBrief",
        render: (t) => <EllipsisText text={t} />,
      },
      {
        title: "Technician",
        dataIndex: ["technician", "fullName"],
        render: (t) => <EllipsisText text={t || "Unassigned"} />,
      },
      {
        title: "Status",
        dataIndex: "status",
        width: 140,
        render: (s) => {
          const m = STATUS_MAP[s] ?? { color: "default", text: s };
          return (
            <Tag
              color={m.color}
              icon={m.icon}
              style={{ borderRadius: 8, padding: "2px 8px" }}
            >
              {m.text}
            </Tag>
          );
        },
      },
      {
        title: "Actions",
        align: "center",
        width: 130,
        render: (_, row) => {
          if (row.status === "DONE") return null;
          return (
            <Space onClick={(e) => e.stopPropagation()}>
              <Tooltip title="Mark Partial Done">
                <Button
                  type="text"
                  size="small"
                  icon={<SyncOutlined style={{ color: "#0891b2" }} />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPartialTarget(row);
                  }}
                />
              </Tooltip>
              <Tooltip title="Assign Technician">
                <Button
                  type="text"
                  size="small"
                  icon={<UserAddOutlined style={{ color: "#52c41a" }} />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAssignTarget(row);
                  }}
                />
              </Tooltip>
              <Tooltip title="Force Close">
                <Button
                  type="text"
                  size="small"
                  icon={<CheckCircleOutlined style={{ color: "#cf1322" }} />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCloseTarget(row);
                  }}
                />
              </Tooltip>
            </Space>
          );
        },
      },
    ],
    [],
  );

  return (
    <AppLayout>
      <PageShell
        title="Service Tickets"
        subtitle="Manage and track all service requests"
        backPath="/super-admin/home"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={{ background: BRAND, borderRadius: 8 }}
            onClick={() => navigate("/super-admin/all-calls/add-call")}
          >
            New Ticket
          </Button>
        }
      >
        <Card style={{ marginBottom: 16, borderRadius: 12 }}>
          <Flex justify="space-between" wrap="wrap" gap={12}>
            <Space wrap>
              <Input
                placeholder="Search ticket, issue, customer..."
                prefix={<SearchOutlined />}
                allowClear
                style={{ width: 300, borderRadius: 8 }}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              <RangePicker
                style={{ borderRadius: 8 }}
                onChange={(_, val) => {
                  setDateRange(val);
                  setPage(1);
                }}
              />
              {(search || dateRange.length > 0) && (
                <Button
                  type="link"
                  danger
                  icon={<ClearOutlined />}
                  onClick={resetFilters}
                >
                  Clear
                </Button>
              )}
            </Space>
          </Flex>
        </Card>

        <Card
          styles={{ body: { padding: 0 } }}
          style={{ borderRadius: 12, overflow: "hidden" }}
        >
          <DataTable
            rowKey="id"
            columns={columns}
            dataSource={response?.data?.data || []}
            loading={isFetching}
            meta={response?.data?.meta}
            onChange={(cp, ps, f) => {
              setPage(cp);
              setLimit(ps);
              setFilters(f);
            }}
            onRow={(record) => ({
              onClick: () => navigate(`/super-admin/all-calls/${record.id}`),
              style: { cursor: "pointer" },
            })}
          />
        </Card>

        <Suspense fallback={<Spin fullscreen />}>
          {partialTarget && (
            <PartialDoneModal
              ticket={partialTarget}
              onClose={() => {
                setPartialTarget(null);
                refetch();
              }}
            />
          )}
          {assignTarget && (
            <AssignTechnicianModal
              ticket={assignTarget}
              onClose={() => {
                setAssignTarget(null);
                refetch();
              }}
            />
          )}
          {closeTarget && (
            <CloseTicketModal
              ticket={closeTarget}
              isAdmin={true}
              onClose={() => {
                setCloseTarget(null);
                refetch();
              }}
            />
          )}
        </Suspense>
      </PageShell>
    </AppLayout>
  );
}
