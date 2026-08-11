import React from "react";
import {
  Card,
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
  Space,
} from "antd";
import {
  EditOutlined,
  PhoneOutlined,
  MailOutlined,
  HomeOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useGetTechnicianQuery } from "@redux/api/technicianApi";

const { Title, Text } = Typography;

const THEME = {
  primary: "#701a40",
  borderRadius: 16,
};

export default function TechnicianDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  // Destructure data correctly - backend returns { success, message, data: { ... } }
  const { data: response, isFetching } = useGetTechnicianQuery(id);
  const tech = response;

  if (isFetching) {
    return (
      <AppLayout>
        <Flex align="center" justify="center" style={{ minHeight: "60vh" }}>
          <Spin size="large" tip="Fetching technician profile..." />
        </Flex>
      </AppLayout>
    );
  }

  const items = [
    {
      key: "1",
      label: "Full Name",
      children: <Text strong>{tech?.fullName}</Text>,
    },
    {
      key: "2",
      label: "Technician ID",
      children: (
        <Tag color="default" style={{ fontWeight: "bold" }}>
          {tech?.techId}
        </Tag>
      ),
    },
    {
      key: "3",
      label: "Status",
      children: (
        <Badge
          status={tech?.isActive ? "success" : "error"}
          text={
            tech?.isActive
              ? "Active Account"
              : tech?.exitDate
                ? "Retired"
                : "Inactive"
          }
        />
      ),
    },
    {
      key: "role",
      label: "Role group",
      children: tech?.orgRole ? (
        <Tag color="purple">{tech.orgRole.name}</Tag>
      ) : (
        <Text type="secondary">Not assigned</Text>
      ),
    },
    {
      key: "access",
      label: "Module access",
      children: (
        <Flex gap={4} wrap="wrap">
          <Tag>Self-scoped</Tag>
          {(tech?.quotationCanCreate ||
            tech?.quotationCanEdit ||
            tech?.quotationCanExport) && <Tag color="geekblue">Quotations</Tag>}
          <Tag color="default">Tickets / Expenses / Reminders via role</Tag>
        </Flex>
      ),
    },
    {
      key: "4",
      label: "Phone Number",
      children: (
        <Space>
          <PhoneOutlined style={{ color: "#8c8c8c" }} />
          <Text copyable>{tech?.phone}</Text>
        </Space>
      ),
    },
    {
      key: "5",
      label: "Email Address",
      children: (
        <Space>
          <MailOutlined style={{ color: "#8c8c8c" }} />
          <Text copyable>{tech?.email}</Text>
        </Space>
      ),
    },
    {
      key: "6",
      label: "PAN Number",
      children: (
        <Tag color="blue" style={{ textTransform: "uppercase" }}>
          <Text copyable textTransform>
            {tech?.panNumber || "Not Provided"}
          </Text>
        </Tag>
      ),
    },
    {
      key: "7",
      label: "City / Region",
      children: tech?.city,
    },
    {
      key: "8",
      label: "Joined Date",
      children: tech?.joinDate
        ? dayjs(tech.joinDate).format("DD MMMM YYYY")
        : "—",
    },
    {
      key: "exitDate",
      label: "Last working day",
      children: tech?.exitDate
        ? dayjs(tech.exitDate).format("DD MMMM YYYY")
        : "—",
    },
    {
      key: "9",
      label: "Date of Birth",
      children: tech?.dob ? dayjs(tech.dob).format("DD MMMM YYYY") : "—",
    },
    {
      key: "10",
      label: "Current Address",
      children: (
        <Flex gap={8}>
          <HomeOutlined style={{ color: "#8c8c8c", marginTop: 4 }} />
          <Text>{tech?.address || "No address on file"}</Text>
        </Flex>
      ),
      span: 3,
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Technician Profile"
        subtitle="Comprehensive view of service staff details"
        backPath="/super-admin/technicians?tab=current"
        extra={[
          <Button
            key="edit"
            type="primary"
            icon={<EditOutlined />}
            onClick={() => navigate(`/super-admin/technicians/edit/${id}`)}
            style={{
              background: THEME.primary,
              borderRadius: 8,
              border: "none",
            }}
          >
            Edit Profile
          </Button>,
        ]}
      >
        <Col span={24}>
          <Card
            bordered={false}
            style={{
              borderRadius: THEME.borderRadius,
              boxShadow: "0 4px 12px rgba(0,0,0,0.03)",
            }}
          >
            {/* Profile Header */}
            <Flex align="center" gap={20} style={{ marginBottom: 24 }}>
              <Avatar
                style={{
                  backgroundColor: tech?.isActive ? THEME.primary : "#f5f5f5",
                  color: tech?.isActive ? "#fff" : "#bfbfbf",
                  fontSize: 24,
                  fontWeight: "bold",
                }}
                size={80}
              >
                {tech?.fullName?.charAt(0).toUpperCase()}
              </Avatar>
              <div>
                <Title level={2} style={{ margin: 0 }}>
                  {tech?.fullName}
                </Title>
                <Flex gap={8} align="center" wrap="wrap">
                  <Text type="secondary" style={{ fontSize: 16 }}>
                    {tech?.techId}
                  </Text>
                  <Divider type="vertical" />
                  <Tag color={tech?.isActive ? "green" : "red"}>
                    {tech?.isActive ? "Verified" : "Pending"}
                  </Tag>
                  {tech?.orgRole && (
                    <Tag color="purple">{tech.orgRole.name}</Tag>
                  )}
                </Flex>
              </div>
            </Flex>

            <Divider />

            <Descriptions
              title={
                <Text strong style={{ fontSize: 18 }}>
                  System Information
                </Text>
              }
              bordered
              column={{ xxl: 3, xl: 3, lg: 2, md: 2, sm: 1, xs: 1 }}
              items={items}
            />
          </Card>
        </Col>
      </PageShell>
    </AppLayout>
  );
}
