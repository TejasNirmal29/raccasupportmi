import React, { useState, Suspense } from "react";
import {
  Card, Row, Col, Typography, Tag, Space, Button, Divider, 
  Timeline, Spin, Result, Flex, Avatar, Image, App
} from "antd";
import {
  CheckCircleOutlined, UserOutlined, MailOutlined, PhoneOutlined,
  HistoryOutlined, EnvironmentOutlined, FileImageOutlined,
  ShopOutlined, ClockCircleOutlined, ArrowRightOutlined,
  ToolOutlined, SafetyCertificateOutlined, UserAddOutlined
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import GstDownloadButton from "@views/SuperAdmin/Customers/GstDownloadButton";
import { useGetTicketQuery, useGetTicketHistoryQuery } from "@redux/api/ticketApi";

const { Text, Paragraph, Title } = Typography;

const BRAND_COLOR = "#701a40";
const SUCCESS_COLOR = "#3B6D11";

// Mapping for clean display
const STATUS_CONFIG = {
  PENDING: { color: "orange", label: "Pending" },
  IN_PROGRESS: { color: "blue", label: "In Progress" },
  PARTIAL_DONE: { color: "cyan", label: "Partial Done" },
  DONE: { color: "green", label: "Done" },
  CLOSED: { color: "default", label: "Closed" },
};

export default function TicketDetailView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notification } = App.useApp();
  const authUser = useSelector((state) => state.auth.user);
  const isAdmin = authUser?.role === "SUPER_ADMIN";

  const { data: res, isLoading, isError } = useGetTicketQuery(id);
  const { data: histRes, isLoading: loadHist } = useGetTicketHistoryQuery(id);

  const ticket = res?.data;
  const history = histRes?.data ?? [];

  if (isLoading) return <Spin fullscreen tip="Fetching ticket details..." />;
  if (isError || !ticket) {
    return (
      <AppLayout>
        <Result status="404" title="Ticket Not Found" extra={<Button onClick={() => navigate(-1)}>Go Back</Button>} />
      </AppLayout>
    );
  }

  const isResolved = ["DONE", "CLOSED"].includes(ticket.status);

  // Helper to determine Creator Identity
  const getCreatorInfo = () => {
    if (ticket.createdByTech) {
      return { name: ticket.createdByTech.fullName, role: "Technician", icon: <ToolOutlined /> };
    }
    if (ticket.createdByUser) {
      return { name: ticket.createdByUser.name, role: "Admin/Staff", icon: <SafetyCertificateOutlined /> };
    }
    return { name: "System Generated", role: "Auto", icon: <ClockCircleOutlined /> };
  };

  const creator = getCreatorInfo();

  return (
    <AppLayout>
      <PageShell
        title={ticket.ticketNo}
        subtitle={
          <Space split={<Divider type="vertical" />}>
            <Tag color={STATUS_CONFIG[ticket.status]?.color}>{STATUS_CONFIG[ticket.status]?.label}</Tag>
            <Tag color={ticket.priority === "HIGH" ? "red" : "blue"}>{ticket.priority} PRIORITY</Tag>
            <Text type="secondary"><EnvironmentOutlined /> {ticket.serviceLocation}</Text>
          </Space>
        }
        backPath={isAdmin ? "/super-admin/all-calls" : "/technician/all-calls"}
      >
        <Row gutter={[24, 24]}>
          {/* Main Content */}
          <Col xs={24} lg={16}>
            <Space direction="vertical" size={20} style={{ width: "100%" }}>
              
              {/* Issue Description Card */}
              <Card bordered={false} className="custom-card shadow-sm">
                <Flex justify="space-between" align="start">
                  <div>
                    <Tag color="purple" style={{ marginBottom: 8 }}>{ticket.productCategory?.name}</Tag>
                    <Title level={4} style={{ marginTop: 0 }}>{ticket.issueBrief}</Title>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>Created Via</Text>
                    <div style={{ fontWeight: 600, color: BRAND_COLOR }}>
                      {creator.icon} {creator.role}
                    </div>
                  </div>
                </Flex>
                
                <Paragraph style={{ color: "#444", fontSize: 15, lineHeight: '1.6' }}>
                  {ticket.description}
                </Paragraph>

                <Divider />

                {/* Attachments Section using your GstDownloadButton logic */}
                {ticket.proofPhotoUrls?.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <Text strong><FileImageOutlined /> Service Attachments</Text>
                    <Flex gap={12} wrap="wrap" style={{ marginTop: 12 }}>
                      {ticket.proofPhotoUrls.map((path, index) => (
                        <GstDownloadButton 
                          key={index} 
                          storedPath={path} 
                          notify={(type, msg) => notification[type]({ message: msg.message, description: msg.description })} 
                          type="proof"
                        />
                      ))}
                    </Flex>
                  </div>
                )}
              </Card>

              {/* Timeline / History */}
              <Card title={<span><HistoryOutlined /> Activity Log</span>} bordered={false} loading={loadHist}>
                <Timeline
                  items={history.map((h) => ({
                    color: h.toStatus === "DONE" ? "green" : BRAND_COLOR,
                    children: (
                      <div className="history-item">
                        <Flex justify="space-between">
                          <Text strong>{h.toStatus.replace("_", " ")}</Text>
                          <Text type="secondary" style={{ fontSize: 11 }}>{new Date(h.changedAt).toLocaleString()}</Text>
                        </Flex>
                        <Text type="secondary" style={{ fontSize: 12 }}>Updated by {h.actorName}</Text>
                        {h.note && <Paragraph italic className="history-note">{h.note}</Paragraph>}
                      </div>
                    )
                  }))}
                />
              </Card>
            </Space>
          </Col>

          {/* Sidebar */}
          <Col xs={24} lg={8}>
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              
              {/* Customer Info */}
              <Card size="small" title="Customer Details">
                <Flex align="center" gap={12} style={{ padding: '8px 0' }}>
                  <Avatar size={48} style={{ backgroundColor: BRAND_COLOR }}>{ticket.customer?.pocName?.[0]}</Avatar>
                  <Flex vertical>
                    <Text strong>{ticket.customer?.pocName}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>{ticket.customer?.companyName}</Text>
                  </Flex>
                </Flex>
                <Divider style={{ margin: '12px 0' }} />
                <Space direction="vertical">
                  <Text><PhoneOutlined /> {ticket.customer?.pocPhone}</Text>
                  <Text><MailOutlined /> {ticket.customer?.pocEmail}</Text>
                </Space>
              </Card>

              {/* Assignment Info */}
              <Card size="small" title="Staff Attribution">
                <KVRow label="Assigned Tech" value={ticket.technician?.fullName || "Unassigned"} />
                <KVRow label="Created By" value={creator.name} />
                {ticket.assignedBy && <KVRow label="Dispatched By" value={ticket.assignedBy.name} />}
                <KVRow label="Created Date" value={new Date(ticket.createdAt).toLocaleDateString()} />
              </Card>

            </Space>
          </Col>
        </Row>

        {/* Action Bar (Only for Technicians if not resolved) */}
        {!isResolved && !isAdmin && (
          <div className="action-footer">
            <Button type="primary" icon={<CheckCircleOutlined />} size="large" block style={{ background: SUCCESS_COLOR }}>
              Submit Resolution
            </Button>
          </div>
        )}
      </PageShell>

      <style>{`
        .custom-card { border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
        .history-note { background: #f5f5f5; padding: 8px; border-radius: 4px; border-left: 3px solid ${BRAND_COLOR}; margin-top: 8px; font-size: 13px; }
        .action-footer { position: sticky; bottom: 0; background: #fff; padding: 16px; margin: 24px -24px -24px -24px; border-top: 1px solid #f0f0f0; }
      `}</style>
    </AppLayout>
  );
}

function KVRow({ label, value }) {
  return (
    <Flex justify="space-between" style={{ marginBottom: 8 }}>
      <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
      <Text strong style={{ fontSize: 13 }}>{value}</Text>
    </Flex>
  );
}