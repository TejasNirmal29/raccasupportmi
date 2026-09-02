import React, { useState } from "react";
import {
  Card,
  Descriptions,
  Typography,
  Button,
  Tooltip,
  Tag,
} from "antd";
import { EditOutlined } from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty, PageLoading } from "@components/PageStates";
import GstDownloadButton from "@components/GstDownloadButton";
import DataTable from "@components/DataTable";
import { useGetWarrantyByIdQuery } from "@redux/api/warrantyApi";
import { useNotifier } from "@components/NotificationProvider";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  WARRANTY_STATUS_COLORS,
  warrantyExpiryHint,
} from "../warrantyUtils";
import { warrantyBasePath } from "@helpers/portalPaths";

const { Text } = Typography;
const BRAND = "var(--brand, #701a40)";

const TICKET_STATUS_COLORS = {
  OPEN: "blue",
  IN_PROGRESS: "processing",
  CLOSED: "default",
  RESOLVED: "green",
  CANCELLED: "red",
};

const PRIORITY_COLORS = {
  LOW: "default",
  MEDIUM: "gold",
  HIGH: "orange",
  CRITICAL: "red",
};

export default function WarrantyView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = warrantyBasePath(pathname);
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canEdit = can(MODULE.WARRANTY, "edit");
  const [ticketPage, setTicketPage] = useState(1);
  const [ticketLimit, setTicketLimit] = useState(5);

  const { data: response, isFetching, isError } = useGetWarrantyByIdQuery(
    { id, ticketPage, ticketLimit },
    { skip: !id },
  );

  const warranty = response?.data?.warranty;
  const ticketData = response?.data?.tickets;
  const expiryHint = warrantyExpiryHint(warranty?.expiresAt, warranty?.status);

  const EllipsisText = ({ text, strong }) => (
    <Tooltip title={text}>
      <Text
        strong={strong}
        ellipsis
        style={{ display: "block", maxWidth: 160 }}
      >
        {text || "—"}
      </Text>
    </Tooltip>
  );

  const ticketColumns = [
    {
      title: "Ticket No",
      dataIndex: "ticketNo",
      key: "ticketNo",
      render: (v) => <Text strong>{v}</Text>,
    },
    {
      title: "Issue",
      dataIndex: "issueBrief",
      key: "issueBrief",
      ellipsis: true,
      render: (v) => <EllipsisText text={v} />,
    },
    {
      title: "Priority",
      dataIndex: "priority",
      key: "priority",
      width: 110,
      render: (v) => (
        <StatusTag status={v} colors={PRIORITY_COLORS} />
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (s) => (
        <StatusTag status={s} colors={TICKET_STATUS_COLORS} />
      ),
    },
    {
      title: "Created",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 120,
      render: (d) => (d ? dayjs(d).format("DD-MMM-YYYY") : "—"),
    },
    {
      title: "Closed",
      dataIndex: "closedAt",
      key: "closedAt",
      width: 120,
      render: (d) => (d ? dayjs(d).format("DD-MMM-YYYY") : "—"),
    },
  ];

  if (isFetching && !warranty) {
    return (
      <AppLayout>
        <PageShell
          title="Warranty"
          subtitle="Loading…"
          roleTag="Warranty"
          backPath={base}
        >
          <PageLoading tip="Loading warranty…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isError || !warranty) {
    return (
      <AppLayout>
        <PageShell
          title="Warranty"
          subtitle="Not found"
          roleTag="Warranty"
          backPath={base}
        >
          <PageEmpty
            title="Warranty not found"
            description="This warranty could not be loaded."
            actionLabel="Back to list"
            onAction={() => navigate(base)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={warranty.warrantyNo || "Warranty"}
        subtitle={[
          warranty.serialNumber,
          warranty.customer?.companyName,
        ]
          .filter(Boolean)
          .join(" · ")}
        roleTag="Warranty"
        backPath={base}
        extra={
          <PageActionBar>
            {canEdit && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => navigate(`${base}/${id}/edit`)}
                style={{ background: BRAND, borderColor: BRAND }}
                aria-label="Edit warranty"
              >
                Edit
              </Button>
            )}
          </PageActionBar>
        }
      >
        <Card style={{ borderRadius: 12, marginBottom: 16 }}>
          <Descriptions bordered column={{ xs: 1, sm: 2, md: 3 }} size="small">
            <Descriptions.Item label="Warranty No">
              <Text strong style={{ color: BRAND }}>
                {warranty.warrantyNo}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Status">
              <SpaceStatus
                status={warranty.status}
                hint={expiryHint}
              />
            </Descriptions.Item>
            <Descriptions.Item label="Serial Number">
              <Text copyable={Boolean(warranty.serialNumber)}>
                {warranty.serialNumber || "—"}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Customer">
              {warranty.customer?.companyName || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Customer ID">
              {warranty.customer?.customerId || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Product Category">
              {warranty.productCategory?.name || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Start Date">
              {warranty.startDate
                ? dayjs(warranty.startDate).format("DD-MMM-YYYY")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Expires At">
              {warranty.expiresAt
                ? dayjs(warranty.expiresAt).format("DD-MMM-YYYY")
                : "—"}
              {expiryHint ? (
                <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                  {expiryHint}
                </Text>
              ) : null}
            </Descriptions.Item>
            <Descriptions.Item label="Period">
              {warranty.periodYears ?? 0}y {warranty.periodMonths ?? 0}m
            </Descriptions.Item>
            <Descriptions.Item label="Created By">
              {warranty.createdByActorName
                ? `${warranty.createdByActorName} (${warranty.createdByActorType || "—"})`
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Created At">
              {warranty.createdAt
                ? dayjs(warranty.createdAt).format("DD-MMM-YYYY HH:mm")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Updated At">
              {warranty.updatedAt
                ? dayjs(warranty.updatedAt).format("DD-MMM-YYYY HH:mm")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Notes" span={3}>
              {warranty.description || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Invoice" span={3}>
              {warranty.invoiceUrl ? (
                <GstDownloadButton
                  storedPath={warranty.invoiceUrl}
                  type="invoice"
                  notify={notify}
                />
              ) : (
                "No invoice uploaded"
              )}
            </Descriptions.Item>
          </Descriptions>
        </Card>

        <Card style={{ borderRadius: 12 }}>
          <Text strong style={{ display: "block", marginBottom: 12 }}>
            Linked tickets ({ticketData?.meta?.total ?? 0})
          </Text>
          <DataTable
            rowKey="id"
            dataSource={ticketData?.data || []}
            columns={ticketColumns}
            loading={isFetching}
            pagination={{
              current: ticketData?.meta?.page || 1,
              pageSize: ticketData?.meta?.limit || 5,
              total: ticketData?.meta?.total || 0,
              showSizeChanger: true,
              pageSizeOptions: ["5", "10", "20"],
              onChange: (p, pageSize) => {
                setTicketPage(p);
                setTicketLimit(pageSize);
              },
            }}
            onRow={(record) => ({
              onClick: () => navigate(`/super-admin/all-calls/${record.id}`),
              style: { cursor: "pointer" },
            })}
            locale={{ emptyText: "No tickets linked to this warranty" }}
          />
        </Card>
      </PageShell>
    </AppLayout>
  );
}

function SpaceStatus({ status, hint }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <StatusTag status={status} colors={WARRANTY_STATUS_COLORS} />
      {hint && status !== "VOID" ? (
        <Tag
          color={
            status === "EXPIRED" || hint.startsWith("Expired")
              ? "error"
              : "warning"
          }
          style={{ marginInlineEnd: 0 }}
        >
          {hint}
        </Tag>
      ) : null}
    </span>
  );
}
