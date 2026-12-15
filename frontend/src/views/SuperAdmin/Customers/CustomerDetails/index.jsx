import React, { useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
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
  Divider,
  Tabs,
  Alert,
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
  GlobalOutlined,
  TagsOutlined,
  UserSwitchOutlined,
  LinkOutlined,
  CopyOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetCustomerQuery,
  useDeleteCustomerMutation,
  useRegenerateCustomerPublicSlugMutation,
} from "@redux/api/customerApi";
import { useSelector } from "react-redux";
import Services from "@services/index";
import CustomerQuotationsTab from "./CustomerQuotationsTab";
import { customerBasePath } from "@helpers/portalPaths";
import { getPublicAppOrigin } from "@helpers/publicOrigin";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Title, Text } = Typography;
const BRAND = "#701a40";

// ─── GST Download Button ──────────────────────────────────────────────────────
const GstDownloadButton = ({ storedPath }) => {
  const [loading, setLoading] = useState(false);

  const filename = storedPath?.replace(/\\/g, "/").split("/").pop() || null;

  const isPdf = filename?.toLowerCase().endsWith(".pdf");

  if (!filename) {
    return (
      <Text type="secondary" style={{ fontSize: 12 }}>
        Not Uploaded
      </Text>
    );
  }

  const handleClick = async (e) => {
    e.stopPropagation();
    setLoading(true);

    try {
      const blob = await Services.downloadFile({
        type: "gst",
        filename,
      });

      const url = URL.createObjectURL(blob);

      // Download for BOTH pdf and image
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      notification.error({
        message: "Document Access Failed",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      size="small"
      loading={loading}
      onClick={handleClick}
      icon={isPdf ? <FilePdfOutlined /> : <PictureOutlined />}
      style={{
        color: BRAND,
        borderColor: `${BRAND}40`,
        borderRadius: 6,
        fontSize: 12,
      }}
    >
      {isPdf ? "Download PDF" : "Download Image"}
    </Button>
  );
};

// ─── Info Row ─────────────────────────────────────────────────────────────────
const InfoRow = ({ icon, label, value, isCopyable = false }) => (
  <Flex
    align="start"
    gap={12}
    style={{ padding: "10px 0", borderBottom: "1px solid #fafafa" }}
  >
    <span style={{ color: BRAND, fontSize: 16, marginTop: 2 }}>{icon}</span>
    <div style={{ flex: 1, minWidth: 0 }}>
      <Text
        type="secondary"
        style={{
          fontSize: 11,
          display: "block",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
        }}
      >
        {label}
      </Text>
      {value ? (
        <Text
          strong
          style={{ fontSize: 14 }}
          copyable={isCopyable ? { text: String(value) } : false}
        >
          {value}
        </Text>
      ) : (
        <Text type="secondary" italic style={{ fontSize: 14 }}>
          Not Provided
        </Text>
      )}
    </div>
  </Flex>
);

// ─── Section Card ─────────────────────────────────────────────────────────────
const SectionCard = ({ title, icon, children }) => (
  <Card
    size="small"
    title={
      <Space>
        <span style={{ color: BRAND }}>{icon}</span>
        <Text strong>{title}</Text>
      </Space>
    }
    style={{ borderRadius: 12, boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}
  >
    {children}
  </Card>
);

// ─── Share Status Link Card ───────────────────────────────────────────────────
// Anyone with the link can view this customer's open tickets (no contact/GST
// data). Regenerating revokes the old link immediately.
const CustomerShareLinkCard = ({
  customerId,
  customer,
  canRegenerate = false,
}) => {
  const [regenerate, { isLoading: isRegenerating }] =
    useRegenerateCustomerPublicSlugMutation();

  const slug = customer?.publicSlug;
  const shareUrl = slug ? `${getPublicAppOrigin()}/c/${slug}` : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      notification.success({ message: "Status link copied to clipboard" });
    } catch (err) {
      notification.error({ message: "Could not copy link" });
    }
  };

  const handleRegenerate = async () => {
    try {
      await regenerate(customerId).unwrap();
      notification.success({ message: "New status link generated" });
    } catch (err) {
      notification.error({
        message: "Could not generate a new link",
        description:
          err?.messages?.[0] || err?.message || "Please try again later.",
      });
    }
  };

  return (
    <SectionCard title="Share Status Link" icon={<LinkOutlined />}>
      <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
        Anyone with this link can view this customer&apos;s open support tickets.
      </Text>
      {customer?.portalEnabled && shareUrl ? (
        <>
          <Text
            strong
            copyable={{ text: shareUrl }}
            style={{ wordBreak: "break-all" }}
          >
            {shareUrl}
          </Text>
          <Flex gap={8} style={{ marginTop: 12 }}>
            <Button
              size="small"
              type="primary"
              icon={<CopyOutlined />}
              onClick={handleCopy}
            >
              Copy
            </Button>
            {canRegenerate && (
              <Popconfirm
                title="Generate a new status link?"
                description="The old link will stop working immediately."
                onConfirm={handleRegenerate}
                okText="Regenerate"
                okButtonProps={{ loading: isRegenerating }}
              >
                <Button size="small" icon={<ReloadOutlined />}>
                  New link
                </Button>
              </Popconfirm>
            )}
          </Flex>
        </>
      ) : customer?.portalEnabled ? (
        <Text type="secondary" italic>
          No public link yet — saving the customer generates one.
        </Text>
      ) : (
        <Text type="secondary" italic>
          Customer portal is disabled, so no public status link is available.
        </Text>
      )}
      {customer?.portalEnabled ? (
        <Alert
          type="info"
          showIcon
          style={{ marginTop: 12 }}
          message="Regenerating revokes the old link, so you can safely share this with the customer."
        />
      ) : null}
    </SectionCard>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
const CustomerView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = customerBasePath(pathname);
  const isTechnicianPortal = pathname.startsWith("/technician");

  const { can, isSystemAdmin } = useModulePermission();
  const canViewCustomers = can(MODULE.CUSTOMERS, "view");
  const canEditCustomers = can(MODULE.CUSTOMERS, "edit");
  const canViewQuotations = can(MODULE.QUOTATIONS, "view");

  const { data: response, isLoading, error } = useGetCustomerQuery(id);
  const [deleteCustomer, { isLoading: isDeleting }] =
    useDeleteCustomerMutation();

  const c = response?.data;

  const handleDelete = async () => {
    try {
      await deleteCustomer(id).unwrap();
      notification.success({ message: "Customer deleted" });
      navigate(base);
    } catch (err) {
      notification.error({
        message: "Deletion failed",
        description: err?.data?.message || "Unknown error",
      });
    }
  };

  if (error) {
    return (
      <AppLayout>
        <PageShell title="Error" backPath={base}>
          <Card>
            <Text type="danger">
              Failed to fetch customer data. Please try again.
            </Text>
          </Card>
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Customer Details"
        subtitle={c ? `Record ID: ${c.customerId}` : "Fetching…"}
        backPath={base}
        extra={
          (isSystemAdmin || canEditCustomers) && (
            <Space key="actions">
              {isSystemAdmin && (
                <Popconfirm
                  title="Delete this customer?"
                  description="This action cannot be undone."
                  onConfirm={handleDelete}
                  okButtonProps={{ loading: isDeleting, danger: true }}
                >
                  <Button danger icon={<DeleteOutlined />}>
                    Delete
                  </Button>
                </Popconfirm>
              )}
              {canEditCustomers && (
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  style={{ background: BRAND }}
                  onClick={() => navigate(`${base}/edit/${id}`)}
                >
                  Edit Profile
                </Button>
              )}
            </Space>
          )
        }
      >
        {isLoading ? (
          <Skeleton active paragraph={{ rows: 14 }} />
        ) : (
          <Tabs
            defaultActiveKey="overview"
            items={[
              {
                key: "overview",
                label: "Overview",
                children: (
          <Row gutter={[20, 20]}>
            {/* ── Left: Main Content ──────────────────────────────────── */}
            <Col xs={24} lg={16}>
              <Flex vertical gap={20}>
                {/* Profile Header */}
                <Card
                  style={{ borderRadius: 12, borderLeft: `6px solid ${BRAND}` }}
                >
                  <Row align="middle" gutter={24}>
                    <Col>
                      <Avatar
                        size={80}
                        icon={<ShopOutlined />}
                        style={{
                          backgroundColor: `${BRAND}10`,
                          color: BRAND,
                          fontSize: 32,
                        }}
                      />
                    </Col>
                    <Col flex={1}>
                      <Title level={3} style={{ margin: 0 }}>
                        {c.companyName}
                      </Title>
                      <Space
                        wrap
                        style={{ marginTop: 6 }}
                        split={<Text type="secondary">|</Text>}
                      >
                        <Text type="secondary">
                          <IdcardOutlined /> {c.customerId}
                        </Text>
                        <Tag color={c.isActive ? "green" : "red"}>
                          {c.isActive ? "ACTIVE" : "INACTIVE"}
                        </Tag>
                        <Tag icon={<TagOutlined />} color="blue">
                          {c.category?.name || "Uncategorized"}
                        </Tag>
                        <Tag color="purple">{c.customerType?.name || "—"}</Tag>
                        {c.portalEnabled && (
                          <Tag icon={<GlobalOutlined />} color="cyan">
                            Portal On
                          </Tag>
                        )}
                      </Space>
                    </Col>
                  </Row>
                </Card>

                {/* Contact & Personnel */}
                <SectionCard
                  title="Contact & Personnel"
                  icon={<PhoneOutlined />}
                >
                  <Row gutter={40}>
                    <Col xs={24} sm={12}>
                      <Text strong>Primary contact</Text>
                      <InfoRow
                        icon={<IdcardOutlined />}
                        label="Contact person"
                        value={c.pocName}
                      />
                      <InfoRow
                        icon={<PhoneOutlined />}
                        label="Phone number"
                        value={c.pocPhone}
                        isCopyable
                      />
                      <InfoRow
                        icon={<MailOutlined />}
                        label="Email address"
                        value={c.pocEmail}
                        isCopyable
                      />
                    </Col>
                    <Col xs={24} sm={12}>
                      <Text strong>Secondary contact</Text>
                      <InfoRow
                        icon={<IdcardOutlined />}
                        label="Contact person"
                        value={c.secondaryPocName}
                      />
                      <InfoRow
                        icon={<PhoneOutlined />}
                        label="Phone number"
                        value={c.secondaryPocPhone}
                        isCopyable
                      />
                      <InfoRow
                        icon={<MailOutlined />}
                        label="Email address"
                        value={c.secondaryPocEmail}
                        isCopyable
                      />
                    </Col>
                    <Col xs={24}>
                      <InfoRow
                        icon={<GlobalOutlined />}
                        label="Portal Access"
                        value={c.portalEnabled ? "Enabled" : "Disabled"}
                      />
                    </Col>
                  </Row>
                </SectionCard>

                {/* Address */}
                <SectionCard
                  title="Primary Address"
                  icon={<EnvironmentOutlined />}
                >
                  <Text style={{ fontSize: 15 }}>
                    {c.address || (
                      <Text type="secondary" italic>
                        No address on record
                      </Text>
                    )}
                  </Text>
                  {c.city && (
                    <div style={{ marginTop: 8 }}>
                      <Tag icon={<EnvironmentOutlined />}>{c.city}</Tag>
                    </div>
                  )}
                  {c.gmapLink && (
                    <div style={{ marginTop: 12 }}>
                      <Button
                        type="link"
                        href={c.gmapLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        icon={<EnvironmentOutlined />}
                        style={{ padding: 0 }}
                      >
                        View on Google Maps
                      </Button>
                    </div>
                  )}
                </SectionCard>

                {/* Product Categories — shown only when customerType allows them */}
                {c.customerType?.allowsProductCategory && (
                  <SectionCard
                    title="Product Categories"
                    icon={<TagsOutlined />}
                  >
                    {c.productCategories?.length > 0 ? (
                      <Flex wrap="wrap" gap={8} style={{ paddingTop: 4 }}>
                        {c.productCategories.map((pc) => (
                          <Tag
                            key={pc.id}
                            icon={<TagsOutlined />}
                            color="geekblue"
                          >
                            {pc.name}
                          </Tag>
                        ))}
                      </Flex>
                    ) : (
                      <Text type="secondary" italic>
                        No product categories assigned
                      </Text>
                    )}
                  </SectionCard>
                )}
              </Flex>
            </Col>

            {/* ── Right: Sidebar ──────────────────────────────────────── */}
            <Col xs={24} lg={8}>
              <Flex vertical gap={20}>
                {/* Tickets Metric */}
                <Card
                  style={{
                    borderRadius: 12,
                    textAlign: "center",
                    background: BRAND,
                  }}
                >
                  <Flex vertical align="center">
                    <Text
                      style={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }}
                    >
                      TOTAL TICKETS
                    </Text>
                    <Title
                      level={1}
                      style={{ color: "white", margin: "4px 0" }}
                    >
                      {c.totalTickets ?? 0}
                    </Title>
                    <Badge
                      status="processing"
                      color="white"
                      text={
                        <span style={{ color: "white" }}>System Tracked</span>
                      }
                    />
                  </Flex>
                </Card>

                {/* Classification */}
                <SectionCard
                  title="Classification"
                  icon={<UserSwitchOutlined />}
                >
                  <InfoRow
                    icon={<TagOutlined />}
                    label="Customer Category"
                    value={c.category?.name}
                  />
                  <InfoRow
                    icon={<UserSwitchOutlined />}
                    label="Customer Type"
                    value={c.customerType?.name}
                  />
                  <div style={{ paddingTop: 8 }}>
                    <Text
                      type="secondary"
                      style={{
                        fontSize: 11,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      Product Categories Allowed
                    </Text>
                    <div style={{ marginTop: 4 }}>
                      <Tag
                        color={
                          c.customerType?.allowsProductCategory
                            ? "green"
                            : "orange"
                        }
                      >
                        {c.customerType?.allowsProductCategory ? "Yes" : "No"}
                      </Tag>
                    </div>
                  </div>
                </SectionCard>

                {/* Tax & Compliance */}
                <SectionCard
                  title="Tax & Compliance"
                  icon={<SafetyCertificateOutlined />}
                >
                  <InfoRow
                    icon={<SafetyCertificateOutlined />}
                    label="GSTIN"
                    value={c.gstNumber}
                    isCopyable
                  />
                  {!isTechnicianPortal && (
                    <div style={{ marginTop: 15 }}>
                      <Text
                        type="secondary"
                        style={{
                          fontSize: 11,
                          display: "block",
                          marginBottom: 8,
                          textTransform: "uppercase",
                        }}
                      >
                        Attached Document
                      </Text>
                      <GstDownloadButton storedPath={c.gstImageUrl} />
                    </div>
                  )}
                </SectionCard>

                {/* Audit Trail */}
                <SectionCard title="Audit Trail" icon={<CalendarOutlined />}>
                  <InfoRow
                    icon={<CalendarOutlined />}
                    label="Created Date"
                    value={new Date(c.createdAt).toLocaleDateString("en-IN", {
                      dateStyle: "medium",
                    })}
                  />
                  <InfoRow
                    icon={<SyncOutlined />}
                    label="Last Modified"
                    value={new Date(c.updatedAt).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  />
                </SectionCard>

                {/* Share Status Link */}
                {canViewCustomers && (
                  <CustomerShareLinkCard
                    customerId={id}
                    customer={c}
                    canRegenerate={canEditCustomers}
                  />
                )}
              </Flex>
            </Col>
          </Row>
                ),
              },
              ...(canViewQuotations
                ? [
                    {
                      key: "quotations",
                      label: "Quotations",
                      children: (
                        <Card style={{ borderRadius: 12 }}>
                          <CustomerQuotationsTab customerId={id} />
                        </Card>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </PageShell>
    </AppLayout>
  );
};

export default CustomerView;
