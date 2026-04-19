import React, { useState } from "react";
import {
  Table,
  Tag,
  Card,
  Typography,
  Space,
  Input,
  Flex,
  Empty,
  Button,
  Badge,
} from "antd";
import {
  SearchOutlined,
  ArrowRightOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  PlusCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import DataTable from "@components/DataTable";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useGetRemindersQuery } from "@redux/api/reminderApi";

dayjs.extend(relativeTime);
const { Text, Title } = Typography;

// Mapping the 'type' field from your payload to Reminder Tags
const REMINDER_TYPE_CONFIG = {
  TICKET_CREATED: {
    color: "blue",
    icon: <PlusCircleOutlined />,
    label: "New Ticket",
  },
  TICKET_CLOSED: {
    color: "green",
    icon: <CheckCircleOutlined />,
    label: "Ticket Closed",
  },
  DEFAULT: {
    color: "orange",
    icon: <ExclamationCircleOutlined />,
    label: "Reminder",
  },
};

export default function ReminderList() {
  const navigate = useNavigate();
  const [params, setParams] = useState({ page: 1, limit: 15, search: "" });

  const { data: res, isFetching } = useGetRemindersQuery(params);

  const reminders = res?.data?.data || [];
  const meta = res?.data?.meta;
  const handleReminderClick = (record) => {
    // Navigates to the ticket detail page using the entityId from payload
    if (record.entityId) {
      navigate(`/super-admin/all-calls/${record.entityId}`);
    }
  };

  const columns = [
    {
      title: "Category",
      dataIndex: "type",
      width: 150,
      render: (type, record) => {
        const config =
          REMINDER_TYPE_CONFIG[type] || REMINDER_TYPE_CONFIG.DEFAULT;
        return (
          <Space>
            {/* badge dot stays visible if isRead is false */}
            {!record.isRead && (
              <Badge dot status="processing" color="#1890ff" />
            )}
            <Tag
              color={config.color}
              icon={config.icon}
              style={{ borderRadius: 4 }}
            >
              {config.label}
            </Tag>
          </Space>
        );
      },
    },
    {
      title: "Reminder Details",
      key: "details",
      render: (_, record) => (
        <Flex vertical gap={2}>
          {/* Title is bold if the reminder is unread */}
          <Text
            strong={!record.isRead}
            style={{
              fontSize: "14px",
              color: record.isRead ? "#595959" : "#262626",
            }}
          >
            {record.title}
          </Text>
          <Text type="secondary" style={{ fontSize: "13px" }}>
            {record.body}
          </Text>
        </Flex>
      ),
    },
    {
      title: "Logged At",
      dataIndex: "createdAt",
      width: 160,
      render: (date) => (
        <Text type="secondary" style={{ fontSize: "12px" }}>
          <ClockCircleOutlined style={{ marginRight: 6 }} />
          {dayjs(date).fromNow()}
        </Text>
      ),
    },
    {
      title: "Action",
      key: "action",
      width: 60,
      align: "center",
      render: (_, record) => (
        <Button
          type="text"
          shape="circle"
          icon={<ArrowRightOutlined />}
          onClick={(e) => {
            e.stopPropagation();
            handleReminderClick(record);
          }}
        />
      ),
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Reminders"
        subtitle="Track ticket creations, closures, and pending actions"
        backPath="/super-admin/home"
      >
        <Flex vertical gap={16}>
          {/* Header & Filter Section */}
          <Card
            bordered={false}
            styles={{ body: { padding: "12px 24px" } }}
            style={{ borderRadius: 12 }}
          >
            <Flex justify="space-between" align="center" wrap="wrap" gap={12}>
              <Title level={5} style={{ margin: 0 }}>
                Recent Reminders
              </Title>
              <Input
                placeholder="Search reminders..."
                prefix={<SearchOutlined />}
                style={{ width: 320 }}
                allowClear
                onChange={(e) =>
                  setParams({ ...params, search: e.target.value, page: 1 })
                }
              />
            </Flex>
          </Card>

          {/* Table Section */}
          <Card
            bordered={false}
            styles={{ body: { padding: 0 } }}
            style={{
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
            }}
          >
            <DataTable
              dataSource={reminders}
              columns={columns}
              loading={isFetching}
              rowKey="id"
              pagination={{
                current: params.page,
                pageSize: params.limit,
                total: meta?.total || 0,
                onChange: (page) => setParams({ ...params, page }),
                showSizeChanger: false,
                style: { padding: "16px 24px" },
              }}
              onRow={(record) => ({
                onClick: () => handleReminderClick(record),
                style: {
                  cursor: "pointer",
                  backgroundColor: record.isRead ? "inherit" : "#f0faff",
                },
              })}
              locale={{
                emptyText: <Empty description="No reminders available" />,
              }}
            />
          </Card>
        </Flex>
      </PageShell>
    </AppLayout>
  );
}
