// src/views/SuperAdmin/Tickets/TicketView.jsx
import React, { useState } from "react";
import {
  Row,
  Col,
  Typography,
  Tag,
  Space,
  Button,
  Divider,
  Timeline,
  Spin,
  Result,
  Flex,
  Avatar,
  Card,
  Tooltip,
  Dropdown,
  Grid,
  Modal,
} from "antd";
import {
  CheckCircleOutlined,
  UserOutlined,
  MailOutlined,
  PhoneOutlined,
  HistoryOutlined,
  EnvironmentOutlined,
  FileImageOutlined,
  ClockCircleOutlined,
  ToolOutlined,
  SafetyCertificateOutlined,
  CalendarOutlined,
  ArrowLeftOutlined,
  FileTextOutlined,
  ApartmentOutlined,
  UserAddOutlined,
  EditOutlined,
  BarcodeOutlined,
  SafetyOutlined,
  TagOutlined,
  SyncOutlined,
  CrownOutlined,
  MoreOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { App } from "antd";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import GstDownloadButton from "@components/GstDownloadButton";
import {
  useGetTicketQuery,
  useGetTicketHistoryQuery,
  useDeleteTicketMutation,
} from "@redux/api/ticketApi";
import CloseTicketModal from "@components/CloseTicketModal";
import PartialDoneModal from "@components/PartialDoneModal";
import AssignTechnicianModal from "@components/AssignTechnicianModal";
import { useNotifier } from "@components/NotificationProvider";
import Helper from "@helpers/common";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
const { Text, Paragraph, Title } = Typography;

const BRAND = "#701a40";
const BRAND_LIGHT = "#f9f0f4";
const SUCCESS = "#3B6D11";
const SUCCESS_LIGHT = "#f0f7e6";
const CYAN = "#0891b2";

const STATUS_CONFIG = {
  PENDING: { color: "orange", label: "Pending" },
  PARTIAL_DONE: { color: "cyan", label: "Partial Done" },
  DONE: { color: "green", label: "Done" },
};
const PRIORITY_CONFIG = {
  LOW: { color: "#6b7280", bg: "#f3f4f6", label: "Low" },
  NORMAL: { color: "#3b82f6", bg: "#eff6ff", label: "Normal" },
  HIGH: { color: "#f59e0b", bg: "#fffbeb", label: "High" },
  URGENT: { color: "#ef4444", bg: "#fef2f2", label: "Urgent" },
};
const WARRANTY_CONFIG = {
  NOT_LINKED: { color: "default", label: "Not Linked" },
  LINKED_IN_WARRANTY: { color: "green", label: "In Warranty" },
  LINKED_EXPIRED: { color: "orange", label: "Expired" },
  LINKED_MANUAL: { color: "purple", label: "Manual" },
};

// ── Small reusable pieces ────────────────────────────────────────────────────
function KV({ label, value }) {
  return (
    <Flex
      justify="space-between"
      align="center"
      style={{ padding: "7px 0", borderBottom: "1px solid #f5f5f5" }}
    >
      <Text style={{ fontSize: 12, color: "#9ca3af" }}>{label}</Text>
      <Text
        strong
        style={{
          fontSize: 13,
          color: "#1f2937",
          maxWidth: 200,
          textAlign: "right",
        }}
      >
        {value ?? (
          <Text type="secondary" italic style={{ fontWeight: 400 }}>
            —
          </Text>
        )}
      </Text>
    </Flex>
  );
}

function SCard({ title, icon, children, extra, style }) {
  return (
    <Card
      size="small"
      bordered={false}
      style={{
        borderRadius: 14,
        boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
        ...style,
      }}
      title={
        <Flex align="center" gap={8}>
          <span style={{ color: BRAND, fontSize: 14 }}>{icon}</span>
          <Text style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>
            {title}
          </Text>
        </Flex>
      }
      extra={extra}
    >
      {children}
    </Card>
  );
}

function getCreatorInfo(ticket) {
  if (ticket.createdByTech)
    return {
      name: ticket.createdByTech.fullName,
      role: "Technician",
      icon: <ToolOutlined />,
    };
  if (ticket.createdByUser)
    return {
      name: ticket.createdByUser.name,
      role: "Admin",
      icon: <SafetyCertificateOutlined />,
    };
  return { name: "System", role: "Auto", icon: <ClockCircleOutlined /> };
}

function getClosedBy(ticket, history) {
  if (ticket.status !== "DONE") return null;
  const ev = [...(history ?? [])].reverse().find((h) => h.toStatus === "DONE");
  if (ev) return { name: ev.actorName, type: ev.actorType };
  return ticket.closedByActorType === "TECHNICIAN"
    ? { name: ticket.technician?.fullName ?? "Technician", type: "TECHNICIAN" }
    : { name: "Admin", type: "USER" };
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function AdminTicketView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();

  const { useBreakpoint } = Grid;
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const { user } = useSelector((state) => state.auth);

  const [closeModal, setCloseModal] = useState(false);
  const [partialModal, setPartialModal] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);

  const { data: res, isLoading, isError, refetch } = useGetTicketQuery(id);
  const { data: histRes, isLoading: loadHist } = useGetTicketHistoryQuery(id);
  const [deleteTicket, { isLoading: isDeleting }] = useDeleteTicketMutation();

  const ticket = res;
  const history = histRes ?? [];
  const isSystemAdmin = user?.isSystemAdmin ?? false;

  const handleDelete = async () => {
    try {
      await deleteTicket(id).unwrap();
      setDeleteModal(false);
      notify("success", {
        message: "Ticket Deleted",
        description: `Ticket ${ticket.ticketNo} has been deleted successfully.`,
      });
      navigate("/super-admin/all-calls");
    } catch (err) {
      setDeleteModal(false);
      notify("error", {
        message: "Delete Failed",
        description:
          Helper.errorHandler(err) ||
          "An error occurred while deleting the ticket.",
      });
    }
  };

  if (isLoading) return <Spin fullscreen tip="Loading ticket..." />;
  if (isError || !ticket) {
    return (
      <AppLayout>
        <Result
          status="404"
          title="Ticket Not Found"
          extra={
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
              Go Back
            </Button>
          }
        />
      </AppLayout>
    );
  }
  const actionItems = [
    ticket.customer?.gmapLink && {
      key: "navigate",
      label: (
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
            ticket.customer.gmapLink,
          )}`}
          target="_blank"
          rel="noreferrer"
        >
          Navigate
        </a>
      ),
      icon: <EnvironmentOutlined />,
    },
    {
      key: "edit",
      label: "Edit",
      icon: <EditOutlined />,
      onClick: () => navigate(`/super-admin/all-calls/${id}/edit`),
    },
    {
      key: "assign",
      label: "Assign",
      icon: <UserAddOutlined />,
      onClick: () => setAssignModal(true),
    },
    {
      key: "partial",
      label: "Partial",
      icon: <SyncOutlined />,
      onClick: () => setPartialModal(true),
    },
    {
      key: "close",
      label: "Close",
      icon: <CheckCircleOutlined />,
      onClick: () => setCloseModal(true),
    },
    isSystemAdmin && {
      key: "delete",
      label: "Delete",
      icon: <DeleteOutlined />,
      onClick: () => setDeleteModal(true),
      danger: true,
    },
  ].filter(Boolean);

  const isResolved = ticket.status === "DONE";
  const creator = getCreatorInfo(ticket);
  const closedBy = getClosedBy(ticket, history);
  const priority = PRIORITY_CONFIG[ticket.priority] ?? PRIORITY_CONFIG.NORMAL;
  const status = STATUS_CONFIG[ticket.status] ?? STATUS_CONFIG.PENDING;
  const warranty =
    WARRANTY_CONFIG[ticket.warrantyLinkStatus] ?? WARRANTY_CONFIG.NOT_LINKED;

  return (
    <AppLayout>
      <PageShell
        title={
          <Flex align="center" gap={12}>
            <span
              style={{
                fontFamily: "monospace",
                fontSize: 20,
                fontWeight: 700,
                color: BRAND,
              }}
            >
              {ticket.ticketNo}
            </span>
            {ticket.createdByTech && (
              <Tooltip title="Created via Tech App">
                <Tag color="volcano" style={{ borderRadius: 20, fontSize: 11 }}>
                  Tech Created
                </Tag>
              </Tooltip>
            )}
          </Flex>
        }
        subtitle={
          <Flex align="center" gap={8} wrap="wrap" style={{ marginTop: 4 }}>
            <Tag
              color={status.color}
              style={{ borderRadius: 20, fontWeight: 600, fontSize: 12 }}
            >
              {status.label}
            </Tag>
            <Tag
              style={{
                borderRadius: 20,
                fontWeight: 600,
                fontSize: 12,
                color: priority.color,
                background: priority.bg,
                border: `1px solid ${priority.color}33`,
              }}
            >
              {priority.label} Priority
            </Tag>
            {ticket.serviceLocation && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                <EnvironmentOutlined style={{ marginRight: 4 }} />
                {ticket.serviceLocation}
              </Text>
            )}
          </Flex>
        }
        backPath="/super-admin/all-calls"
        extra={
          !isResolved &&
          (isMobile ? (
            <Dropdown menu={{ items: actionItems }} trigger={["click"]}>
              <Button icon={<MoreOutlined />} style={{ borderRadius: 8 }}>
                Actions
              </Button>
            </Dropdown>
          ) : (
            <Flex gap={8} wrap="wrap" justify="flex-end">
              {ticket.customer?.gmapLink && (
                <Button
                  icon={<EnvironmentOutlined />}
                  href={ticket.customer.gmapLink}
                  target="_blank"
                  style={{ borderRadius: 8 }}
                >
                  Navigate
                </Button>
              )}

              <Button
                icon={<EditOutlined />}
                onClick={() => navigate(`/super-admin/all-calls/${id}/edit`)}
                style={{ borderRadius: 8 }}
              >
                Edit
              </Button>

              <Button
                icon={<UserAddOutlined />}
                onClick={() => setAssignModal(true)}
                style={{ borderRadius: 8 }}
              >
                Assign
              </Button>

              <Button
                icon={<SyncOutlined />}
                onClick={() => setPartialModal(true)}
                style={{ borderRadius: 8, borderColor: CYAN, color: CYAN }}
              >
                Partial
              </Button>

              <Button
                danger
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={() => setCloseModal(true)}
                style={{ borderRadius: 8 }}
              >
                Close
              </Button>

              {isSystemAdmin && (
                <Button
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => setDeleteModal(true)}
                  style={{ borderRadius: 8 }}
                >
                  Delete
                </Button>
              )}
            </Flex>
          ))
        }
      >
        <Row gutter={[16, 16]}>
          {/* ── LEFT COLUMN ─────────────────────────────────────────────────── */}
          <Col xs={24} lg={16}>
            <Space direction="vertical" size={14} style={{ width: "100%" }}>
              {/* Issue */}
              <SCard
                icon={<FileTextOutlined />}
                title="Issue Details"
                extra={
                  <Flex gap={6}>
                    <Tag
                      color="purple"
                      style={{ borderRadius: 20, fontSize: 11 }}
                    >
                      {ticket.productCategory?.name}
                      {ticket.otherProduct ? ` — ${ticket.otherProduct}` : ""}
                    </Tag>
                    {ticket.issueType && (
                      <Tag
                        color="volcano"
                        style={{ borderRadius: 20, fontSize: 11 }}
                      >
                        {ticket.issueType.name}
                      </Tag>
                    )}
                  </Flex>
                }
              >
                <Title
                  level={4}
                  style={{ margin: "10px 0 4px", color: "#111827" }}
                >
                  {ticket.issueBrief}
                </Title>
                {ticket.description ? (
                  <Paragraph
                    style={{
                      color: "#6b7280",
                      lineHeight: 1.7,
                      marginBottom: 0,
                    }}
                  >
                    {ticket.description}
                  </Paragraph>
                ) : (
                  <Text type="secondary" italic>
                    No description provided.
                  </Text>
                )}
                {ticket.secondaryPhone && (
                  <>
                    <Divider style={{ margin: "12px 0" }} />
                    <Flex align="center" gap={8}>
                      <PhoneOutlined style={{ color: BRAND }} />
                      <Text style={{ fontSize: 13 }}>
                        On-site Contact:{" "}
                        <Text strong>{ticket.secondaryPhone}</Text>
                      </Text>
                    </Flex>
                  </>
                )}
              </SCard>

              {/* Resolution */}
              {isResolved && (ticket.callOutcome || ticket.workNotes) && (
                <SCard
                  icon={<CheckCircleOutlined />}
                  title="Resolution Details"
                  style={{ borderLeft: `3px solid ${SUCCESS}` }}
                >
                  {ticket.callOutcome && (
                    <div style={{ marginBottom: 12 }}>
                      <Text
                        style={{
                          fontSize: 11,
                          color: "#9ca3af",
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                        }}
                      >
                        Call Outcome
                      </Text>
                      <Paragraph
                        style={{
                          margin: "4px 0 0",
                          color: "#1f2937",
                          fontWeight: 500,
                        }}
                      >
                        {ticket.callOutcome}
                      </Paragraph>
                    </div>
                  )}
                  {ticket.workNotes && (
                    <div>
                      <Text
                        style={{
                          fontSize: 11,
                          color: "#9ca3af",
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                        }}
                      >
                        Work Notes
                      </Text>
                      <Paragraph
                        style={{ margin: "4px 0 0", color: "#374151" }}
                      >
                        {ticket.workNotes}
                      </Paragraph>
                    </div>
                  )}
                  {closedBy && (
                    <Flex
                      align="center"
                      gap={8}
                      style={{
                        marginTop: 12,
                        padding: "10px 12px",
                        background: SUCCESS_LIGHT,
                        borderRadius: 8,
                      }}
                    >
                      {closedBy.type === "TECHNICIAN" ? (
                        <ToolOutlined style={{ color: SUCCESS }} />
                      ) : (
                        <CrownOutlined style={{ color: SUCCESS }} />
                      )}
                      <Text style={{ fontSize: 13, color: SUCCESS }}>
                        Closed by{" "}
                        <Text strong style={{ color: SUCCESS }}>
                          {closedBy.name}
                        </Text>{" "}
                        (
                        {closedBy.type === "TECHNICIAN"
                          ? "Technician"
                          : "Admin"}
                        )
                      </Text>
                      {ticket.closedAt && (
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, marginLeft: "auto" }}
                        >
                          {new Date(ticket.closedAt).toLocaleString()}
                        </Text>
                      )}
                    </Flex>
                  )}
                </SCard>
              )}

              {/* Proof Photos */}
              {ticket.proofPhotoUrls?.length > 0 && (
                <SCard
                  icon={<FileImageOutlined />}
                  title={`Attachments (${ticket.proofPhotoUrls.length})`}
                >
                  <Flex gap={10} wrap="wrap" style={{ paddingTop: 8 }}>
                    {ticket.proofPhotoUrls.map((path, i) => (
                      <GstDownloadButton
                        key={i}
                        storedPath={path}
                        notify={(type, msg) =>
                          notification[type]({
                            message: msg.message,
                            description: msg.description,
                          })
                        }
                        type="proof"
                      />
                    ))}
                  </Flex>
                </SCard>
              )}

              {/* Activity Log */}
              <SCard icon={<HistoryOutlined />} title="Activity Log">
                {loadHist ? (
                  <Flex justify="center" style={{ padding: 24 }}>
                    <Spin />
                  </Flex>
                ) : history.length === 0 ? (
                  <Text type="secondary" italic>
                    No history yet.
                  </Text>
                ) : (
                  <Timeline
                    style={{ paddingTop: 12 }}
                    items={history.map((h, i) => ({
                      color:
                        h.toStatus === "DONE"
                          ? SUCCESS
                          : h.toStatus === "PARTIAL_DONE"
                            ? CYAN
                            : BRAND,
                      dot:
                        i === history.length - 1 ? (
                          <div
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: "50%",
                              background:
                                h.toStatus === "DONE" ? SUCCESS : BRAND,
                              boxShadow: `0 0 0 3px ${h.toStatus === "DONE" ? SUCCESS_LIGHT : BRAND_LIGHT}`,
                            }}
                          />
                        ) : undefined,
                      children: (
                        <div style={{ paddingBottom: 4 }}>
                          <Flex justify="space-between" align="center">
                            <Flex align="center" gap={8}>
                              <Tag
                                color={
                                  STATUS_CONFIG[h.toStatus]?.color ?? "default"
                                }
                                style={{
                                  borderRadius: 20,
                                  fontSize: 11,
                                  margin: 0,
                                }}
                              >
                                {h.toStatus.replace("_", " ")}
                              </Tag>
                              <Text style={{ fontSize: 12, color: "#374151" }}>
                                by{" "}
                                <Text
                                  strong
                                  style={{
                                    color:
                                      h.actorType === "TECHNICIAN"
                                        ? BRAND
                                        : "#1d4ed8",
                                  }}
                                >
                                  {h.actorName}
                                </Text>{" "}
                                <Text type="secondary" style={{ fontSize: 11 }}>
                                  (
                                  {h.actorType === "TECHNICIAN"
                                    ? "Tech"
                                    : "Admin"}
                                  )
                                </Text>
                              </Text>
                            </Flex>
                            <Text
                              type="secondary"
                              style={{ fontSize: 11, whiteSpace: "nowrap" }}
                            >
                              {new Date(h.changedAt).toLocaleString()}
                            </Text>
                          </Flex>
                          {h.note && (
                            <div
                              style={{
                                marginTop: 6,
                                padding: "6px 10px",
                                background: "#f8fafc",
                                borderRadius: 6,
                                borderLeft: `3px solid ${BRAND}44`,
                                fontSize: 12,
                                color: "#6b7280",
                              }}
                            >
                              {h.note}
                            </div>
                          )}
                        </div>
                      ),
                    }))}
                  />
                )}
              </SCard>
            </Space>
          </Col>

          {/* ── RIGHT SIDEBAR ────────────────────────────────────────────────── */}
          <Col xs={24} lg={8}>
            <Space direction="vertical" size={14} style={{ width: "100%" }}>
              {/* Customer */}
              <SCard icon={<UserOutlined />} title="Customer">
                <Flex align="center" gap={12} style={{ margin: "10px 0 14px" }}>
                  <Avatar
                    size={44}
                    style={{
                      background: BRAND,
                      flexShrink: 0,
                      fontWeight: 700,
                      fontSize: 16,
                    }}
                  >
                    {ticket.customer?.pocName?.[0]?.toUpperCase()}
                  </Avatar>
                  <div>
                    <Text strong style={{ display: "block", fontSize: 14 }}>
                      {ticket.customer?.pocName}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {ticket.customer?.companyName}
                    </Text>
                    {ticket.customer?.category && (
                      <Tag
                        color="blue"
                        style={{ borderRadius: 20, fontSize: 10, marginTop: 4 }}
                      >
                        {ticket.customer.category.name}
                      </Tag>
                    )}
                  </div>
                </Flex>
                <Space direction="vertical" size={6} style={{ width: "100%" }}>
                  <Flex align="center" gap={8}>
                    <PhoneOutlined style={{ color: BRAND, fontSize: 12 }} />
                    <Text style={{ fontSize: 13 }}>
                      {customerContactPhone(ticket.customer)}
                    </Text>
                  </Flex>
                  <Flex align="center" gap={8}>
                    <MailOutlined style={{ color: BRAND, fontSize: 12 }} />
                    <Text style={{ fontSize: 13 }}>
                      {ticket.customer?.pocEmail}
                    </Text>
                  </Flex>
                  {ticket.customer?.gmapLink && (
                    <Flex align="center" gap={8}>
                      <EnvironmentOutlined
                        style={{ color: BRAND, fontSize: 12 }}
                      />
                      <a
                        href={ticket.customer.gmapLink}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 13, color: BRAND }}
                      >
                        View on Map
                      </a>
                    </Flex>
                  )}
                </Space>
              </SCard>

              {/* Ticket Info */}
              <SCard icon={<TagOutlined />} title="Ticket Info">
                <div style={{ paddingTop: 4 }}>
                  <KV
                    label="Ticket No"
                    value={
                      <Text style={{ fontFamily: "monospace", color: BRAND }}>
                        {ticket.ticketNo}
                      </Text>
                    }
                  />
                  <KV
                    label="Source"
                    value={
                      <Tag style={{ borderRadius: 20, fontSize: 11 }}>
                        {ticket.source?.replace("_", " ")}
                      </Tag>
                    }
                  />
                  <KV label="Category" value={ticket.productCategory?.name} />
                  {ticket.otherProduct && (
                    <KV label="Product" value={ticket.otherProduct} />
                  )}
                  <KV
                    label="Issue Type"
                    value={ticket.issueType?.name ?? "N/A"}
                  />
                  <KV
                    label="Job Type"
                    value={
                      <Tag
                        color="geekblue"
                        style={{ borderRadius: 20, fontSize: 11 }}
                      >
                        {ticket.jobType?.name}
                        {ticket.jobType?.isOther && ticket.otherJobType
                          ? `: ${ticket.otherJobType}`
                          : null}
                      </Tag>
                    }
                  />
                  <KV
                    label="Priority"
                    value={
                      <Tag
                        style={{
                          borderRadius: 20,
                          fontSize: 11,
                          margin: 0,
                          color: priority.color,
                          background: priority.bg,
                          border: `1px solid ${priority.color}44`,
                        }}
                      >
                        {priority.label}
                      </Tag>
                    }
                  />
                  <KV
                    label="Status"
                    value={
                      <Tag
                        color={status.color}
                        style={{ borderRadius: 20, fontSize: 11, margin: 0 }}
                      >
                        {status.label}
                      </Tag>
                    }
                  />
                  <KV
                    label="Created"
                    value={new Date(ticket.createdAt).toLocaleDateString(
                      "en-IN",
                      { day: "numeric", month: "short", year: "numeric" },
                    )}
                  />
                  {ticket.closedAt && (
                    <KV
                      label="Closed"
                      value={new Date(ticket.closedAt).toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short", year: "numeric" },
                      )}
                    />
                  )}
                </div>
              </SCard>

              {/* Warranty / Serial */}
              {(ticket.serialNumber || ticket.warranty) && (
                <SCard icon={<SafetyOutlined />} title="Warranty">
                  <div style={{ paddingTop: 4 }}>
                    {ticket.serialNumber && (
                      <KV
                        label="Serial No"
                        value={
                          <Flex align="center" gap={6}>
                            <BarcodeOutlined
                              style={{ fontSize: 12, color: "#6b7280" }}
                            />
                            <Text
                              style={{ fontFamily: "monospace", fontSize: 13 }}
                            >
                              {ticket.serialNumber}
                            </Text>
                          </Flex>
                        }
                      />
                    )}
                    <KV
                      label="Link Status"
                      value={
                        <Tag
                          color={warranty.color}
                          style={{ borderRadius: 20, fontSize: 11, margin: 0 }}
                        >
                          {warranty.label}
                        </Tag>
                      }
                    />
                    {ticket.warranty && (
                      <>
                        <KV
                          label="Warranty No"
                          value={ticket.warranty.warrantyNo}
                        />
                        <KV
                          label="Expires"
                          value={new Date(
                            ticket.warranty.expiresAt,
                          ).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        />
                      </>
                    )}
                  </div>
                </SCard>
              )}

              {/* Staff Attribution */}
              <SCard icon={<ApartmentOutlined />} title="Staff Attribution">
                <div style={{ paddingTop: 4 }}>
                  <KV
                    label="Assigned Techs"
                    value={
                      ticket.ticketAssignments &&
                      ticket.ticketAssignments.length > 0 ? (
                        <Flex
                          align="center"
                          gap={8}
                          justify="flex-end"
                          wrap="wrap"
                        >
                          {ticket.ticketAssignments.map((assignment, i) => (
                            <Flex
                              key={assignment.id || i}
                              align="center"
                              gap={4}
                            >
                              <Avatar
                                size={18}
                                style={{ background: BRAND, fontSize: 10 }}
                              >
                                {assignment.technician?.fullName?.[0]?.toUpperCase()}
                              </Avatar>
                              <span style={{ fontSize: 12 }}>
                                {assignment.technician?.fullName}
                              </span>
                              {i < ticket.ticketAssignments.length - 1 && (
                                <span style={{ color: "#d1d5db" }}>•</span>
                              )}
                            </Flex>
                          ))}
                        </Flex>
                      ) : ticket.technician ? (
                        <Flex align="center" gap={6} justify="flex-end">
                          <Avatar
                            size={18}
                            style={{ background: BRAND, fontSize: 10 }}
                          >
                            {ticket.technician.fullName[0]}
                          </Avatar>
                          <span>{ticket.technician.fullName}</span>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            #{ticket.technician.techId}
                          </Text>
                        </Flex>
                      ) : (
                        <Tag style={{ borderRadius: 20, fontSize: 11 }}>
                          Unassigned
                        </Tag>
                      )
                    }
                  />
                  <KV
                    label="Created By"
                    value={
                      <Flex align="center" gap={6} justify="flex-end">
                        <span
                          style={{
                            fontSize: 12,
                            color:
                              creator.role === "Technician" ? BRAND : "#1d4ed8",
                          }}
                        >
                          {creator.icon}
                        </span>
                        <span>{creator.name}</span>
                        <Tag
                          style={{
                            borderRadius: 20,
                            fontSize: 10,
                            margin: 0,
                            lineHeight: "16px",
                            padding: "0 6px",
                          }}
                        >
                          {creator.role}
                        </Tag>
                      </Flex>
                    }
                  />
                  {ticket.assignedBy && (
                    <KV
                      label="Dispatched By"
                      value={
                        <Flex align="center" gap={6} justify="flex-end">
                          <CrownOutlined
                            style={{ color: "#1d4ed8", fontSize: 12 }}
                          />
                          <span>{ticket.assignedBy.name}</span>
                        </Flex>
                      }
                    />
                  )}
                  {isResolved && closedBy && (
                    <KV
                      label="Closed By"
                      value={
                        <Flex align="center" gap={6} justify="flex-end">
                          {closedBy.type === "TECHNICIAN" ? (
                            <ToolOutlined
                              style={{ color: SUCCESS, fontSize: 12 }}
                            />
                          ) : (
                            <CrownOutlined
                              style={{ color: SUCCESS, fontSize: 12 }}
                            />
                          )}
                          <span style={{ color: SUCCESS }}>
                            {closedBy.name}
                          </span>
                          <Tag
                            color={
                              closedBy.type === "TECHNICIAN"
                                ? "volcano"
                                : "blue"
                            }
                            style={{
                              borderRadius: 20,
                              fontSize: 10,
                              margin: 0,
                              lineHeight: "16px",
                              padding: "0 6px",
                            }}
                          >
                            {closedBy.type === "TECHNICIAN" ? "Tech" : "Admin"}
                          </Tag>
                        </Flex>
                      }
                    />
                  )}
                </div>
              </SCard>
            </Space>
          </Col>
        </Row>
      </PageShell>

      {closeModal && (
        <CloseTicketModal
          ticket={ticket}
          isAdmin
          onClose={() => {
            setCloseModal(false);
            refetch();
          }}
        />
      )}
      {partialModal && (
        <PartialDoneModal
          ticket={ticket}
          onClose={() => {
            setPartialModal(false);
            refetch();
          }}
          role="SUPER_ADMIN"
        />
      )}
      {assignModal && (
        <AssignTechnicianModal
          ticket={ticket}
          onClose={() => {
            setAssignModal(false);
            refetch();
          }}
        />
      )}

      <Modal
        title="Delete Ticket"
        open={deleteModal}
        onCancel={() => setDeleteModal(false)}
        footer={[
          <Button key="cancel" onClick={() => setDeleteModal(false)}>
            Cancel
          </Button>,
          <Button
            key="delete"
            danger
            type="primary"
            loading={isDeleting}
            onClick={handleDelete}
          >
            Delete Ticket
          </Button>,
        ]}
      >
        <p>
          Are you sure you want to delete ticket{" "}
          <strong>{ticket?.ticketNo}</strong>?
        </p>
        <p style={{ color: "#ef4444", fontSize: 12 }}>
          ⚠️ This action cannot be undone.
        </p>
      </Modal>
    </AppLayout>
  );
}
