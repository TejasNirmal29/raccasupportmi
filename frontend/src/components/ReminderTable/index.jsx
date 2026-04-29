import React from "react";
import { Tag, Space, Typography, Button, Badge, Empty, Flex } from "antd";
import {
  ArrowRightOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  PlusCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);
import DataTable from "@components/DataTable";

const { Text } = Typography;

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

export default function ReminderTable({
  data = [],
  loading,
  meta,
  params,
  setParams,
  onRowClick,
}) {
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
            {!record.isRead && <Badge dot />}
            <Tag color={config.color} icon={config.icon}>
              {config.label}
            </Tag>
          </Space>
        );
      },
    },
    {
      title: "Details",
      render: (_, record) => (
        <Flex vertical>
          <Text strong={!record.isRead}>{record.title}</Text>
          <Text type="secondary">{record.body}</Text>
        </Flex>
      ),
    },
    {
      title: "Time",
      dataIndex: "createdAt",
      width: 160,
      render: (date) => (
        <Text type="secondary">
          <ClockCircleOutlined /> {dayjs(date).fromNow()}
        </Text>
      ),
    },
    {
      title: "",
      width: 60,
      render: (_, record) => (
        <Button
          type="text"
          icon={<ArrowRightOutlined />}
          onClick={(e) => {
            e.stopPropagation();
            onRowClick(record);
          }}
        />
      ),
    },
  ];

  return (
    <DataTable
      dataSource={data}
      columns={columns}
      loading={loading}
      rowKey="id"
      pagination={{
        current: params.page,
        pageSize: params.limit,
        total: meta?.total || 0,
        onChange: (page) => setParams({ ...params, page }),
      }}
      onRow={(record) => ({
        onClick: () => onRowClick(record),
        style: {
          cursor: "pointer",
          backgroundColor: record.isRead ? "inherit" : "#f0faff",
        },
      })}
      locale={{
        emptyText: <Empty description="No reminders" />,
      }}
    />
  );
}
