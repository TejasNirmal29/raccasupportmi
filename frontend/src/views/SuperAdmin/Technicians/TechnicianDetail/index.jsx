import React from "react";
import {
  Card,
  Row,
  Col,
  Typography,
  Tag,
  Button,
  Descriptions,
  Badge,
  Spin,
  Avatar,
  Divider,
  Flex,
} from "antd";
import { EditOutlined, UserOutlined } from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useGetTechnicianQuery } from "@redux/api/technicianApi";

const { Title, Text } = Typography;
const PRIMARY_COLOR = "#1e88e5";
export default function TechnicianDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: technician, isFetching } = useGetTechnicianQuery(id);

  if (isFetching) {
    return (
      <AppLayout>
        <div style={{ padding: "100px 0", textAlign: "center" }}>
          <Spin size="large" tip="Fetching technician records..." />
        </div>
      </AppLayout>
    );
  }

  const items = [
    {
      key: "1",
      label: "Full Name",
      children: technician?.fullName,
      span: { xs: 3, sm: 1.5, md: 1 },
    },
    {
      key: "2",
      label: "Technician ID",
      children: <Text copyable>{technician?.techId}</Text>,
      span: { xs: 3, sm: 1.5, md: 1 },
    },
    {
      key: "3",
      label: "Status",
      children: (
        <Badge
          status={technician?.isActive ? "success" : "error"}
          text={technician?.isActive ? "Active Account" : "Inactive"}
        />
      ),
      span: { xs: 3, sm: 1.5, md: 1 },
    },
    {
      key: "4",
      label: "Phone Number",
      children: technician?.phone,
      span: { xs: 3, sm: 1.5, md: 1 },
    },
    {
      key: "5",
      label: "Email Address",
      children: technician?.email,
      span: { xs: 3, sm: 1.5, md: 2 },
    },
    {
      key: "6",
      label: "PAN Number",
      children: (
        <Tag color="blue">{technician?.panNumber || "Not Provided"}</Tag>
      ),
    },
    {
      key: "7",
      label: "City / Region",
      children: technician?.city,
    },
    {
      key: "8",
      label: "Joined Date",
      children: technician?.joinDate
        ? dayjs(technician.joinDate).format("DD MMMM YYYY")
        : "—",
    },
    {
      key: "9",
      label: "Current Address",
      children: technician?.address || "No address on file",
      span: 3,
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Technician Profile"
        subtitle="View comprehensive details and history"
        backPath="/super-admin/technicians"
        extra={[
          <Button
            key="edit"
            type="primary"
            icon={<EditOutlined />}
            onClick={() => navigate(`/super-admin/technicians/edit/${id}`)}
            style={{ background: "#701a40", borderRadius: 8 }}
          >
            Edit Profile
          </Button>,
        ]}
      >
        <Col span={24}>
          <Card
            bordered={false}
            style={{
              borderRadius: 16,
              boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
            }}
          >
            <Flex align="center" gap={20} style={{ marginBottom: 24 }}>
              <Avatar
                style={{
                  backgroundColor: technician?.isActive
                    ? "#1677ff" // AntD primary blue
                    : "#f0f0f0",
                  color: technician?.isActive ? "#fff" : "#8c8c8c",
                  verticalAlign: "middle",
                }}
                size={48}
              >
                {technician?.fullName?.charAt(0).toUpperCase()}
              </Avatar>
              <div>
                <Title level={3} style={{ margin: 0 }}>
                  {technician?.fullName}
                </Title>
                <Text type="secondary">
                  {technician?.techId} • Registered Technician
                </Text>
              </div>
            </Flex>

            <Divider />

            <Descriptions
              title="Professional Information"
              bordered
              column={{ xxl: 3, xl: 3, lg: 3, md: 3, sm: 2, xs: 1 }}
              items={items}
            />
          </Card>
        </Col>
      </PageShell>
    </AppLayout>
  );
}
