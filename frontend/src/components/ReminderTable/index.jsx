import React from "react";
import { Tag, Space, Typography, Button, Badge, Empty, Flex } from "antd";
import {
  ArrowRightOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);
import DataTable from "@components/DataTable";

const { Text } = Typography;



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
      title: "Ticket No",
      dataIndex: "ticketNo",
      width: 180,
      render: (text, record) => (
        <Space>
          <Text strong>{text}</Text>
          {record.priority === "HIGH" && <Tag color="red">High</Tag>}
        </Space>
      ),
    },
    {
      title: "Issue Brief",
      dataIndex: "issueBrief",
      render: (text) => (
        <Text ellipsis={{ tooltip: text }} style={{ maxWidth: 300 }}>
          {text}
        </Text>
      ),
    },
    {
      title: "Company",
      dataIndex: "companyName",
      render: (text) => <Text type="secondary">{text}</Text>,
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 120,
      render: (status) => (
        <Tag color={status === "PENDING" ? "orange" : "green"}>{status}</Tag>
      ),
    },
    {
      title: "Time Open",
      dataIndex: "hoursOpen",
      width: 130,
      render: (hours) => (
        <Space>
          <ClockCircleOutlined />
          <Text>{hours}h</Text>
        </Space>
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
