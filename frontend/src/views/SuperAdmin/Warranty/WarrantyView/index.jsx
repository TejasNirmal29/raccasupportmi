import React, { useState } from "react";
import {
  Card,
  Descriptions,
  Tag,
  Table,
  Typography,
  Divider,
  Spin,
  Button,
  Space,
  Tooltip,
} from "antd";
import { EditOutlined, ArrowLeftOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import GstDownloadButton from "@components/GstDownloadButton";
import { useGetWarrantyByIdQuery } from "@redux/api/warrantyApi";
import { useNotifier } from "@components/NotificationProvider";
import DataTable from "@components/DataTable";

const { Title, Text } = Typography;

const STATUS_COLOR = { ACTIVE: "green", EXPIRED: "orange", VOID: "red" };
const TICKET_STATUS_COLOR = {
  OPEN: "blue",
  IN_PROGRESS: "processing",
  CLOSED: "default",
  RESOLVED: "green",
  CANCELLED: "red",
};

export default function WarrantyView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [ticketPage, setTicketPage] = useState(1);
  const [ticketLimit, setTicketLimit] = useState(5);

  const { data: response, isFetching } = useGetWarrantyByIdQuery(
    { id, ticketPage, ticketLimit },
    { skip: !id },
  );

  const warranty = response?.data?.warranty;
  const ticketData = response?.data?.tickets;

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
      render: (v) => <Typography.Text strong>{v}</Typography.Text>,
    },
    {
      title: "IssueBrief",
      dataIndex: "issueBrief",
      key: "issueBrief",
      ellipsis: true,
      render: (v) => <EllipsisText text={v} strong={false} />,
    },

    {
      title: "Priority",
      dataIndex: "priority",
      key: "priority",
      render: (v) => {
        const c = {
          LOW: "default",
          MEDIUM: "warning",
          HIGH: "error",
          CRITICAL: "error",
        };
        return <Tag color={c[v]}>{v}</Tag>;
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (s) => <Tag color={TICKET_STATUS_COLOR[s]}>{s}</Tag>,
    },
    {
      title: "Created",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (d) => dayjs(d).format("DD-MMM-YYYY"),
    },
    {
      title: "Closed",
      dataIndex: "closedAt",
      key: "closedAt",
      render: (d) => (d ? dayjs(d).format("DD-MMM-YYYY") : "—"),
    },
  ];

  if (isFetching && !warranty) {
    return (
      <AppLayout>
        <PageShell
          title="Warranty Detail"
          subtitle="View warranty details"
          backPath="/super-admin/warranty"
        >
          <Spin
            size="large"
            style={{ display: "block", marginTop: 80, textAlign: "center" }}
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={`Warranty — ${warranty?.warrantyNo ?? ""}`}
        subtitle="View warranty details"
        backPath="/super-admin/warranty"
        extra={
          <Button
            type="primary"
            icon={<EditOutlined />}
            onClick={() => navigate(`/super-admin/warranty/${id}/edit`)}
            style={{ background: "#701a40", border: "none" }}
          >
            Edit
          </Button>
        }
      >
        {/* ── Warranty Detail Card ── */}
        <Card style={{ borderRadius: 16, marginBottom: 24 }}>
          <Title level={5} style={{ marginBottom: 16 }}>
            Warranty Information
          </Title>
          <Descriptions bordered column={{ xs: 1, sm: 2, md: 3 }} size="small">
            <Descriptions.Item label="Warranty No">
              <Typography.Text strong style={{ color: "#701a40" }}>
                {warranty?.warrantyNo}
              </Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label="Status">
              <Tag color={STATUS_COLOR[warranty?.status]}>
                {warranty?.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Serial Number">
              {warranty?.serialNumber}
            </Descriptions.Item>
            <Descriptions.Item label="Customer">
              {warranty?.customer?.companyName}
            </Descriptions.Item>
            <Descriptions.Item label="Customer ID">
              {warranty?.customer?.customerId}
            </Descriptions.Item>
            <Descriptions.Item label="Product Category">
              {warranty?.productCategory?.name}
            </Descriptions.Item>
            <Descriptions.Item label="Start Date">
              {warranty?.startDate
                ? dayjs(warranty.startDate).format("DD-MMM-YYYY")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Expires At">
              {warranty?.expiresAt
                ? dayjs(warranty.expiresAt).format("DD-MMM-YYYY")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Period">
              {warranty?.periodYears}y {warranty?.periodMonths}m
            </Descriptions.Item>
            <Descriptions.Item label="Created By">
              {warranty?.createdByActorName} ({warranty?.createdByActorType})
            </Descriptions.Item>
            <Descriptions.Item label="Created At">
              {warranty?.createdAt
                ? dayjs(warranty.createdAt).format("DD-MMM-YYYY HH:mm")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Updated At">
              {warranty?.updatedAt
                ? dayjs(warranty.updatedAt).format("DD-MMM-YYYY HH:mm")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Description" span={3}>
              {warranty?.description || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Invoice" span={3}>
              {warranty?.invoiceUrl ? (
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

        {/* ── Linked Tickets ── */}
        <Card style={{ borderRadius: 16 }}>
          <Title level={5} style={{ marginBottom: 16 }}>
            Linked Tickets ({ticketData?.meta?.total ?? 0})
          </Title>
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
              onChange: (page, pageSize) => {
                setTicketPage(page);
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
