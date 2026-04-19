import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Card,
  Tag,
  Button,
  Space,
  Typography,
  Flex,
  Skeleton,
  Popconfirm,
  Tooltip,
  notification,
  Row,
  Col,
  Avatar,
  Badge,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  ShopOutlined,
  SafetyCertificateOutlined,
  FilePdfOutlined,
  PictureOutlined,
  IdcardOutlined,
  TagOutlined,
  CalendarOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetCustomerQuery,
  useDeleteCustomerMutation,
} from "@redux/api/customerApi";
import Services from "@services/index";

const { Title, Text } = Typography;
const BRAND = "#701a40";

// ─── GST Download Button ─────────────────────────────────────────────────────
const GstDownloadButton = ({ storedPath }) => {
  const [loading, setLoading] = useState(false);
  const filename = storedPath?.replace(/\\/g, "/").split("/").pop() || null;
  const isPdf = filename?.toLowerCase().endsWith(".pdf");

  if (!filename) return <Text type="secondary">—</Text>;

  const handleClick = async (e) => {
    e.stopPropagation();
    setLoading(true);
    try {
      const blob = await Services.downloadFile({ type: "gst", filename });
      const url = URL.createObjectURL(blob);
      if (isPdf) {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      notification.error({ message: "Document Access Failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Tooltip title={isPdf ? "Download PDF" : "View Image"}>
      <Button
        size="small"
        loading={loading}
        onClick={handleClick}
        icon={isPdf ? <FilePdfOutlined /> : <PictureOutlined />}
        style={{ color: BRAND, borderColor: `${BRAND}50`, borderRadius: 6 }}
      >
        {isPdf ? "PDF" : "IMG"}
      </Button>
    </Tooltip>
  );
};

// ─── Info Row ─────────────────────────────────────────────────────────────────
const InfoRow = ({ icon, label, value }) => (
  <div
    style={{
      display: "flex",
      alignItems: "flex-start",
      gap: 10,
      padding: "8px 0",
      borderBottom: "1px solid #f0f0f0",
    }}
  >
    <span style={{ color: BRAND, fontSize: 14, marginTop: 2 }}>{icon}</span>
    <div style={{ flex: 1 }}>
      <Text
        type="secondary"
        style={{ fontSize: 11, display: "block", lineHeight: 1.2 }}
      >
        {label}
      </Text>
      <Text strong style={{ fontSize: 13 }}>
        {value || <Text type="secondary">—</Text>}
      </Text>
    </div>
  </div>
);

// ─── Section Card ─────────────────────────────────────────────────────────────
const SectionCard = ({ title, icon, children, style = {} }) => (
  <Card
    size="small"
    title={
      <Space size={6}>
        <span style={{ color: BRAND }}>{icon}</span>
        <Text strong style={{ fontSize: 13 }}>
          {title}
        </Text>
      </Space>
    }
    style={{ borderRadius: 12, border: "1px solid #f0f0f0", ...style }}
    bodyStyle={{ padding: "4px 16px 12px" }}
    headStyle={{
      borderBottom: "1px solid #f5f5f5",
      padding: "0 16px",
      minHeight: 40,
    }}
  >
    {children}
  </Card>
);

// ─── Main Component ───────────────────────────────────────────────────────────
const CustomerView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: response, isLoading, error } = useGetCustomerQuery(id);
  const [deleteCustomer, { isLoading: isDeleting }] =
    useDeleteCustomerMutation();

  const c = response?.data;

  const handleDelete = async () => {
    try {
      await deleteCustomer(id).unwrap();
      notification.success({ message: "Customer deleted successfully" });
      navigate("/super-admin/customers");
    } catch {
      notification.error({ message: "Deletion failed" });
    }
  };

  if (error)
    return (
      <AppLayout>
        <PageShell title="Error" backPath="/super-admin/customers">
          <Card>Error loading customer details.</Card>
        </PageShell>
      </AppLayout>
    );

  return (
    <AppLayout>
      <PageShell
        title="Customer Profile"
        subtitle={c ? `#${c.customerId} · ${c.companyName}` : "Loading..."}
        backPath="/super-admin/customers"
        extra={[
          <Flex>
          <Popconfirm
            key="delete"
            title="Delete Customer"
            description="This action cannot be undone."
            onConfirm={handleDelete}
            okButtonProps={{ loading: isDeleting, danger: true }}
          >
            <Button danger icon={<DeleteOutlined />}>
              Delete
            </Button>
          </Popconfirm>,
          <Button
            key="edit"
            type="primary"
            icon={<EditOutlined />}
            style={{ background: BRAND, border: "none" }}
            onClick={() => navigate(`/super-admin/customers/edit/${id}`)}
          >
            Edit
          </Button>,
          </Flex>
        ]}
      >
        {isLoading ? (
          <Skeleton active avatar paragraph={{ rows: 10 }} />
        ) : (
          <Row gutter={[20, 20]}>
            {/* ── Left ─────────────────────────────────────────── */}
            <Col xs={24} lg={16}>
              <Space direction="vertical" size={16} style={{ width: "100%" }}>
                {/* Header Card */}
                <Card
                  style={{
                    borderRadius: 12,
                    borderLeft: `5px solid ${BRAND}`,
                    border: "1px solid #f0f0f0",
                  }}
                >
                  <Row justify="space-between" align="middle">
                    <Col>
                      <Space size={14}>
                        <Avatar
                          size={56}
                          icon={<ShopOutlined />}
                          style={{
                            background: `${BRAND}15`,
                            color: BRAND,
                            fontSize: 22,
                          }}
                        />
                        <div>
                          <Title
                            level={4}
                            style={{ margin: 0, color: "#1a1a2e" }}
                          >
                            {c.companyName}
                          </Title>
                          <Space size={12}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              <IdcardOutlined style={{ marginRight: 4 }} />
                              {c.customerId}
                            </Text>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              <EnvironmentOutlined style={{ marginRight: 4 }} />
                              {c.city}
                            </Text>
                          </Space>
                        </div>
                      </Space>
                    </Col>
                    <Col>
                      <Space direction="vertical" align="end" size={4}>
                        <Tag
                          color={c.isActive ? "green" : "red"}
                          style={{ borderRadius: 6, margin: 0 }}
                        >
                          {c.isActive ? "ACTIVE" : "INACTIVE"}
                        </Tag>
                        <Tag
                          icon={<TagOutlined />}
                          style={{
                            borderRadius: 6,
                            margin: 0,
                            borderColor: `${BRAND}40`,
                            color: BRAND,
                            background: `${BRAND}08`,
                          }}
                        >
                          {c.category?.name}
                        </Tag>
                      </Space>
                    </Col>
                  </Row>
                </Card>

                {/* Contact Info */}
                <SectionCard
                  title="Contact Information"
                  icon={<PhoneOutlined />}
                >
                  <Row gutter={16}>
                    <Col xs={24} sm={12}>
                      <InfoRow
                        icon={<PhoneOutlined />}
                        label="Phone"
                        value={c.pocPhone}
                      />
                      <InfoRow
                        icon={<MailOutlined />}
                        label="Email"
                        value={c.pocEmail}
                      />
                    </Col>
                    <Col xs={24} sm={12}>
                      <InfoRow
                        icon={<ShopOutlined />}
                        label="POC Name"
                        value={c.pocName}
                      />
                      <InfoRow
                        icon={<EnvironmentOutlined />}
                        label="Address"
                        value={c.address}
                      />
                    </Col>
                  </Row>
                </SectionCard>

                {/* Category & Tickets */}
                <SectionCard title="Classification" icon={<TagOutlined />}>
                  <Row gutter={16}>
                    <Col xs={24} sm={8}>
                      <div style={{ textAlign: "center", padding: "12px 0" }}>
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, display: "block" }}
                        >
                          Category
                        </Text>
                        <Text strong style={{ fontSize: 14 }}>
                          {c.category?.name}
                        </Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          Prefix: {c.category?.prefix}
                        </Text>
                      </div>
                    </Col>
                    <Col xs={24} sm={8}>
                      <div style={{ textAlign: "center", padding: "12px 0" }}>
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, display: "block" }}
                        >
                          Total Tickets
                        </Text>
                        <Text strong style={{ fontSize: 22, color: BRAND }}>
                          {c.totalTickets}
                        </Text>
                      </div>
                    </Col>
                    <Col xs={24} sm={8}>
                      <div style={{ textAlign: "center", padding: "12px 0" }}>
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, display: "block" }}
                        >
                          Status
                        </Text>
                        <Badge
                          status={c.isActive ? "success" : "error"}
                          text={
                            <Text strong>
                              {c.isActive ? "Active" : "Inactive"}
                            </Text>
                          }
                        />
                      </div>
                    </Col>
                  </Row>
                </SectionCard>
              </Space>
            </Col>

            {/* ── Right ────────────────────────────────────────── */}
            <Col xs={24} lg={8}>
              <Space direction="vertical" size={16} style={{ width: "100%" }}>
                {/* GST / Tax */}
                <SectionCard
                  title="Tax Information"
                  icon={<SafetyCertificateOutlined />}
                >
                  <InfoRow
                    icon={<SafetyCertificateOutlined />}
                    label="GST Number"
                    value={
                      c.gstNumber ? (
                        <Text code style={{ fontSize: 12 }}>
                          {c.gstNumber}
                        </Text>
                      ) : null
                    }
                  />
                  <div style={{ padding: "8px 0" }}>
                    <Text
                      type="secondary"
                      style={{
                        fontSize: 11,
                        display: "block",
                        marginBottom: 6,
                      }}
                    >
                      GST Document
                    </Text>
                    <GstDownloadButton storedPath={c.gstImageUrl} />
                  </div>
                </SectionCard>

                {/* Audit */}
                <SectionCard title="Audit Details" icon={<CalendarOutlined />}>
                  <InfoRow
                    icon={<CalendarOutlined />}
                    label="Created On"
                    value={new Date(c.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  />
                  <InfoRow
                    icon={<SyncOutlined />}
                    label="Last Updated"
                    value={new Date(c.updatedAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  />
                </SectionCard>
              </Space>
            </Col>
          </Row>
        )}
      </PageShell>
    </AppLayout>
  );
};

export default CustomerView;
