import React, { useMemo, useState } from "react";
import {
  Button,
  Card,
  DatePicker,
  Flex,
  Input,
  Select,
  Tag,
  Typography,
} from "antd";
import {
  SearchOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import FilterBar from "@components/FilterBar";
import { useDebounce } from "use-debounce";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useListAuditLogsQuery } from "@redux/api/auditApi";
import {
  ACTION_COLORS,
  ENTITY_COLORS,
  ACTOR_COLORS,
  formatAction,
  formatActorType,
  formatDateTime,
  formatDetailPreview,
  formatEntityType,
} from "./formatters";

const { Text, Paragraph } = Typography;

const AuditTrailPage = ({ embedded = false }) => {
  const navigate = useNavigate();
  const { can, isSystemAdmin } = useModulePermission();
  const canViewAudit = can(MODULE.AUDIT, "view") || isSystemAdmin;

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [filters, setFilters] = useState({
    search: "",
    action: undefined,
    entityType: undefined,
    actorType: undefined,
    dateRange: null,
  });
  // debounce the whole filters object so searches and filter combos are sent together
  const [debouncedFilters] = useDebounce(filters, 400);

  const fromDate = debouncedFilters.dateRange?.[0]
    ? dayjs(debouncedFilters.dateRange[0]).startOf("day").toISOString()
    : undefined;
  const toDate = debouncedFilters.dateRange?.[1]
    ? dayjs(debouncedFilters.dateRange[1]).endOf("day").toISOString()
    : undefined;

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      ...(debouncedFilters.search && { search: debouncedFilters.search }),
      ...(debouncedFilters.action && { action: debouncedFilters.action }),
      ...(debouncedFilters.entityType && { entityType: debouncedFilters.entityType }),
      ...(debouncedFilters.actorType && { actorType: debouncedFilters.actorType }),
      ...(fromDate && { fromDate }),
      ...(toDate && { toDate }),
    }),
    [page, limit, debouncedFilters, fromDate, toDate],
  );

  const { data, isFetching } = useListAuditLogsQuery(queryParams, {
    skip: !canViewAudit,
  });

  const rows = Array.isArray(data?.data?.data) ? data.data.data : [];
  const meta = data?.data?.meta;

  // Allowed AuditAction enum values (keep in sync with backend Prisma schema)
  const ALLOWED_ACTIONS = [
    "TICKET_CREATED",
    "TICKET_CREATED_BY_CUSTOMER",
    "TICKET_UPDATED",
    "TICKET_CLOSED",
    "TICKET_DELETED",
    "TICKET_STATUS_CHANGED",
    "TECHNICIAN_ASSIGNED",
    "TECHNICIAN_CREATED",
    "TECHNICIAN_UPDATED",
    "TECHNICIAN_DELETED",
    "CUSTOMER_CREATED",
    "CUSTOMER_UPDATED",
    "CUSTOMER_DELETED",
    "ADMIN_CREATED",
    "ADMIN_UPDATED",
    "ADMIN_DELETED",
    "PRODUCT_CATEGORY_CREATED",
    "PRODUCT_CATEGORY_UPDATED",
    "PRODUCT_CATEGORY_DELETED",
    "ISSUE_TYPE_CREATED",
    "ISSUE_TYPE_UPDATED",
    "ISSUE_TYPE_DELETED",
    "JOB_TYPE_CREATED",
    "JOB_TYPE_UPDATED",
    "JOB_TYPE_DELETED",
    "WARRANTY_CREATED",
    "WARRANTY_UPDATED",
    "WARRANTY_DELETED",
    "ESCALATION_SENT",
    "NOTIFICATION_SENT",
    "LOGIN",
    "CLOCK_IN",
    "CLOCK_OUT",
    "CUSTOMER_TYPE_CREATED",
    "CUSTOMER_TYPE_UPDATED",
    "CUSTOMER_TYPE_DELETED",
    "EXPENSE_CREATED",
    "EXPENSE_UPDATED",
    "EXPENSE_APPROVED",
    "EXPENSE_REJECTED",
    "QUOTATION_CREATED",
    "QUOTATION_UPDATED",
    "QUOTATION_DELETED",
    "QUOTATION_APPROVED",
    "QUOTATION_REJECTED",
    "QUOTATION_SENT",
    "QUOTATION_DUPLICATED",
    "QUOTATION_CONVERTED",
    "QUOTATION_EXPIRED",
    "QUOTATION_EXPORTED",
    "QUOTATION_SETTINGS_UPDATED",
    "QUOTATION_COMMENT_ADDED",
    "QUOTATION_ATTACHMENT_ADDED",
    "QUOTATION_ATTACHMENT_DELETED",
  ];

  const actionOptions = useMemo(() => {
    const values = new Set([
      // prefer allowed actions only to avoid sending invalid enum values
      ...Object.keys(ACTION_COLORS).filter((k) => ALLOWED_ACTIONS.includes(k)),
      ...rows.map((row) => row?.action).filter(Boolean).filter((v) => ALLOWED_ACTIONS.includes(v)),
    ]);
    return Array.from(values).sort();
  }, [rows]);

  const entityTypeOptions = useMemo(() => {
    const values = new Set([
      ...Object.keys(ENTITY_COLORS),
      ...rows.map((row) => row?.entityType).filter(Boolean),
    ]);
    return Array.from(values).sort();
  }, [rows]);

  const actorTypeOptions = useMemo(() => {
    const values = new Set([
      "USER",
      "TECHNICIAN",
      ...rows.map((row) => row?.actorType).filter(Boolean),
    ]);
    return Array.from(values).sort();
  }, [rows]);

  const handleReset = () => {
    setFilters({
      search: "",
      action: undefined,
      entityType: undefined,
      actorType: undefined,
      dateRange: null,
    });
    setPage(1);
  };

  const hasFilters = Boolean(
    filters.search ||
      filters.action ||
      filters.entityType ||
      filters.actorType ||
      filters.dateRange,
  );

  const columns = useMemo(
    () => [
      {
        title: "Timestamp",
        dataIndex: "createdAt",
        width: 180,
        render: (value) => (
          <Flex vertical gap={2}>
            <Text style={{ fontSize: 12, fontWeight: 600 }}>
              {formatDateTime(value)}
            </Text>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {dayjs(value).format("DD MMM YYYY")}
            </Text>
          </Flex>
        ),
      },
      {
        title: "Action",
        dataIndex: "action",
        width: 180,
        render: (value) => (
          <Tag color={ACTION_COLORS[value] || "default"} style={{ borderRadius: 999, fontWeight: 600 }}>
            {formatAction(value)}
          </Tag>
        ),
      },
      {
        title: "Entity",
        width: 180,
        render: (_, row) => (
          <Flex vertical gap={4}>
            <Tag color={ENTITY_COLORS[row.entityType] || "default"} style={{ width: "fit-content", margin: 0 }}>
              {formatEntityType(row.entityType)}
            </Tag>
            <Text type="secondary" style={{ fontSize: 12, wordBreak: "break-all" }}>
              {row.entityId}
            </Text>
          </Flex>
        ),
      },
      {
        title: "Actor",
        width: 180,
        render: (_, row) => (
          <Flex vertical gap={4}>
            <Text strong style={{ fontSize: 13 }}>
              {row.actorName}
            </Text>
            <Tag color={ACTOR_COLORS[row.actorType] || "default"} style={{ width: "fit-content", margin: 0 }}>
              {formatActorType(row.actorType)}
            </Tag>
          </Flex>
        ),
      },
      {
        title: "Reference",
        width: 160,
        render: (_, row) =>
          row.ticket?.ticketNo ? (
            <Tag icon={<FileTextOutlined />} color="purple" style={{ margin: 0 }}>
              {row.ticket.ticketNo}
            </Tag>
          ) : (
            <Text type="secondary">—</Text>
          ),
      },
      {
        title: "IP",
        dataIndex: "ipAddress",
        width: 140,
        render: (value) => (
          <Tag icon={<ClockCircleOutlined />} color={value ? "cyan" : "default"} style={{ margin: 0 }}>
            {value || "—"}
          </Tag>
        ),
      },
      {
        title: "Detail",
        width: 320,
        render: (_, row) => {
          const text = formatDetailPreview(row.detail, 3);
          return (
            <div
              style={{
                background: "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)",
                border: "1px solid #e2e8f0",
                borderRadius: 14,
                padding: "10px 12px",
              }}
            >
              <Paragraph
                ellipsis={{ rows: 2, tooltip: text }}
                style={{
                  marginBottom: 0,
                  fontSize: 12,
                  whiteSpace: "normal",
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                }}
              >
                {text}
              </Paragraph>
            </div>
          );
        },
      },
      {
        key: "action",
        title: "View",
        width: 110,
        render: (_, row) => (
          <Button size="small" onClick={() => navigate(`/super-admin/audit-trail/${row.id}`)}>
            View
          </Button>
        ),
      },
    ],
    [navigate],
  );

  if (!canViewAudit) {
    const denied = (
      <Card>
        <Text type="secondary">
          Access restricted. Ask an administrator to grant the Audit module.
        </Text>
      </Card>
    );
    if (embedded) return denied;
    return (
      <AppLayout>
        <PageShell
          title="Audit"
          subtitle="Requires Audit view permission"
          roleTag="Super Admin"
          backPath="/super-admin/settings?module=audit"
        >
          {denied}
        </PageShell>
      </AppLayout>
    );
  }

  const body = (
    <>
        <FilterBar
          extra={
            hasFilters ? (
              <Button type="link" icon={<ClearOutlined />} onClick={handleReset}>
                Reset
              </Button>
            ) : null
          }
        >
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search user, entity, ticket, IP..."
            value={filters.search}
            onChange={(e) => {
              setFilters((prev) => ({ ...prev, search: e.target.value }));
              setPage(1);
            }}
            style={{ width: 280 }}
          />
          <Select
            allowClear
            showSearch
            placeholder="Action"
            value={filters.action}
            onChange={(value) => {
              setFilters((prev) => ({ ...prev, action: value }));
              setPage(1);
            }}
            options={actionOptions.map((value) => ({
              label: formatAction(value),
              value,
            }))}
            style={{ width: 220 }}
            popupMatchSelectWidth={false}
            optionFilterProp="label"
          />
          <Select
            allowClear
            showSearch
            placeholder="Entity type"
            value={filters.entityType}
            onChange={(value) => {
              setFilters((prev) => ({ ...prev, entityType: value }));
              setPage(1);
            }}
            options={entityTypeOptions.map((value) => ({
              label: formatEntityType(value),
              value,
            }))}
            style={{ width: 180 }}
            optionFilterProp="label"
          />
          <Select
            allowClear
            showSearch
            placeholder="Actor type"
            value={filters.actorType}
            onChange={(value) => {
              setFilters((prev) => ({ ...prev, actorType: value }));
              setPage(1);
            }}
            options={actorTypeOptions.map((value) => ({
              label: formatActorType(value),
              value,
            }))}
            style={{ width: 180 }}
            optionFilterProp="label"
          />
          <DatePicker.RangePicker
            value={filters.dateRange}
            onChange={(value) => {
              setFilters((prev) => ({ ...prev, dateRange: value ?? null }));
              setPage(1);
            }}
            allowClear
            style={{ width: 280 }}
            placeholder={["From date", "To date"]}
          />
        </FilterBar>

        <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
          <DataTable
            dataSource={rows}
            columns={columns}
            rowKey="id"
            loading={isFetching}
            meta={meta}
            onChange={(nextPage, nextLimit) => {
              setPage(nextPage);
              setLimit(nextLimit);
            }}
          />
        </Card>
    </>
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Audit"
        subtitle="Append-only action history for the platform"
        roleTag="Super Admin"
        backPath="/super-admin/settings?module=audit"
      >
        {body}
      </PageShell>
    </AppLayout>
  );
};

export default AuditTrailPage;
