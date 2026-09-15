// src/views/SuperAdmin/Tickets/EditTicket.jsx
import React, { useEffect, useState, useMemo } from "react";
import {
  Form,
  Input,
  Select,
  Button,
  Row,
  Col,
  Typography,
  Tag,
  Spin,
  Result,
} from "antd";
import { useNavigate, useParams } from "react-router-dom";
import {
  SaveOutlined,
  BarcodeOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  ClockCircleFilled,
  LoadingOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import {
  useGetTicketQuery,
  useUpdateTicketMutation,
  useAssignTechnicianMutation,
  useRemoveTechnicianMutation,
} from "@redux/api/ticketApi";
import TechnicianOptionsSelect from "@components/TechnicianOptionsSelect";
import {
  useGetProductCategoryOptionsQuery,
} from "@redux/api/serviceApi";
import { useLazyLookupWarrantyQuery } from "@redux/api/warrantyApi";
import { useGetBranchOptionsQuery } from "@redux/api/branchesApi";
import Helpers from "@helpers/common";
import {
  assignmentToValue,
  parseAssigneeValues,
  toAssigneeValue,
} from "@helpers/ticketAssignees";
import { useDebounce } from "use-debounce";

const { Text } = Typography;
const BRAND = "#701a40";

// ── Warranty status config ────────────────────────────────────────────────────
const WARRANTY_STATUS = {
  ACTIVE: {
    icon: <CheckCircleFilled />,
    color: "#16a34a",
    bg: "#f0fdf4",
    border: "#bbf7d0",
    label: "Active",
  },
  EXPIRED: {
    icon: <CloseCircleFilled />,
    color: "#dc2626",
    bg: "#fef2f2",
    border: "#fecaca",
    label: "Expired",
  },
  EXPIRING_SOON: {
    icon: <ClockCircleFilled />,
    color: "#d97706",
    bg: "#fffbeb",
    border: "#fde68a",
    label: "Expiring Soon",
  },
};

// ── Warranty Banner ───────────────────────────────────────────────────────────
const WarrantyBanner = ({ data, isLoading, notFound }) => {
  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          background: "#f9fafb",
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          marginTop: 8,
          color: "#6b7280",
          fontSize: 13,
        }}
      >
        <LoadingOutlined style={{ fontSize: 15 }} spin />
        Looking up warranty…
      </div>
    );
  }

  if (notFound) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          background: "#fafafa",
          border: "1px dashed #d1d5db",
          borderRadius: 12,
          marginTop: 8,
          color: "#9ca3af",
          fontSize: 13,
        }}
      >
        <CloseCircleFilled style={{ color: "#d1d5db" }} />
        No warranty record found for this serial number.
      </div>
    );
  }

  if (!data) return null;

  const cfg = WARRANTY_STATUS[data.status] ?? WARRANTY_STATUS.ACTIVE;
  const expiry = data.expiresAt
    ? new Date(data.expiresAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "12px 18px",
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius: 12,
        marginTop: 8,
      }}
    >
      <span style={{ color: cfg.color, fontSize: 18 }}>{cfg.icon}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: cfg.color }}>
          Warranty {cfg.label}
          {data.warrantyNo && (
            <span style={{ fontWeight: 400, color: "#6b7280", marginLeft: 8 }}>
              #{data.warrantyNo}
            </span>
          )}
        </div>
        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
          {data.productCategory?.name && (
            <span style={{ marginRight: 12 }}>
              Category:{" "}
              <strong style={{ color: "#374151" }}>
                {data.productCategory.name}
              </strong>
            </span>
          )}
          {expiry && (
            <span>
              {data.status === "EXPIRED" ? "Expired" : "Expires"}:{" "}
              <strong style={{ color: "#374151" }}>{expiry}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Main component ────────────────────────────────────────────────────────────
export default function AdminEditTicket() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  // "Other" state for category, issue type, and job type
  const [isOtherCategory, setIsOtherCategory] = useState(false);

  const [serial, setSerial] = useState("");
  const [debouncedSerial] = useDebounce(serial, 600);
  const [warrantyResult, setWarrantyResult] = useState(null); // null | data | "NOT_FOUND"

  // ── API ──────────────────────────────────────────────────────────────────────
  const { data: ticket, isLoading, isError } = useGetTicketQuery(id);
  const [updateTicket, { isLoading: isSaving }] = useUpdateTicketMutation();
  const [assignTechnician] = useAssignTechnicianMutation();
  const [removeTechnician] = useRemoveTechnicianMutation();
  const [lookupWarranty, { isFetching: isLookingUp }] =
    useLazyLookupWarrantyQuery();

  // Fetch all product categories so the user can change category on edit
  const { data: categoryRes } = useGetProductCategoryOptionsQuery();
  const {
    data: branchRes,
    isFetching: areBranchesFetching,
    isError: areBranchesUnavailable,
  } = useGetBranchOptionsQuery();
  const selectedBranchId = Form.useWatch("branchId", form) || ticket?.branchId;

  const categoryOptions = useMemo(
    () =>
      (categoryRes?.data ?? []).map((c) => ({
        label: c.name,
        value: c.id,
        isOther: c.isOther,
      })),
    [categoryRes],
  );

  // ── Populate form once ticket loads ──────────────────────────────────────────
  useEffect(() => {
    if (ticket) {
      form.setFieldsValue({
        priority: ticket.priority,
        issueBrief: ticket.issueBrief,
        description: ticket.description,
        serviceLocation: ticket.serviceLocation,
        secondaryPhone: ticket.secondaryPhone,
        serialNumber: ticket.serialNumber,
        productCategoryId: ticket.productCategoryId,
        otherProduct: ticket.otherProduct,
        branchId: ticket.branchId,
        technicianIds: [
          ...new Set(
            (ticket.ticketAssignments ?? [])
              .map(assignmentToValue)
              .concat(
                ticket.technicianId
                  ? [toAssigneeValue("TECHNICIAN", ticket.technicianId)]
                  : [],
              )
              .filter(Boolean),
          ),
        ],
      });

      setIsOtherCategory(!!ticket.productCategory?.isOther);

      // Seed serial for initial warranty lookup
      if (ticket.serialNumber) setSerial(ticket.serialNumber);
    }
  }, [ticket, form]);

  // ── Auto-lookup warranty when debounced serial changes ───────────────────────
  useEffect(() => {
    const customerId = ticket?.customerId;
    if (!debouncedSerial || !customerId) {
      setWarrantyResult(null);
      return;
    }

    let cancelled = false;

    lookupWarranty({ serialNumber: debouncedSerial, customerId })
      .unwrap()
      .then((res) => {
        if (!cancelled) setWarrantyResult(res?.data ?? "NOT_FOUND");
      })
      .catch(() => {
        if (!cancelled) setWarrantyResult("NOT_FOUND");
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSerial, ticket?.customerId]);

  // ── Guard: loading / error ────────────────────────────────────────────────────
  if (isLoading) return <Spin fullscreen />;
  if (isError || !ticket) {
    return (
      <AppLayout>
        <Result
          status="404"
          title="Ticket not found"
          extra={
            <Button onClick={() => navigate("/super-admin/all-calls")}>
              Go back
            </Button>
          }
        />
      </AppLayout>
    );
  }

  if (ticket.status === "DONE") {
    return (
      <AppLayout>
        <PageShell title="Edit Ticket" backPath="/super-admin/all-calls">
          <Result
            status="warning"
            title="Ticket is closed"
            subTitle="Closed tickets cannot be edited."
            extra={
              <Button onClick={() => navigate(`/super-admin/all-calls/${id}`)}>
                View Ticket
              </Button>
            }
          />
        </PageShell>
      </AppLayout>
    );
  }

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleCategoryChange = (_, opt) => {
    setIsOtherCategory(!!opt?.isOther);
    form.setFieldsValue({
      otherProduct: undefined,
    });
  };

  // ── Submit ────────────────────────────────────────────────────────────────────
  const onFinish = async (values) => {
    try {
      const nextAssigneeIds = values.technicianIds ?? [];
      if (ticket.branchId && nextAssigneeIds.length < 1) {
        notify("error", {
          message: "Assignee required",
          description: "At least one technician or Super Admin must be assigned.",
        });
        return;
      }

      // Remove empty / undefined / null values
      const cleaned = Object.fromEntries(
        Object.entries(values).filter(
          ([key, v]) =>
            key !== "technicianIds" &&
            v !== undefined &&
            v !== null &&
            v !== "",
        ),
      );

      if (!isOtherCategory) delete cleaned.otherProduct;

      // An unassigned public ticket must be triaged to a branch before people
      // can be assigned; the backend enforces the same branch membership rules.
      if (!ticket.branchId && !cleaned.branchId) {
        notify("error", {
          message: "Branch required",
          description: "Choose the responsible branch before assigning the ticket.",
        });
        return;
      }

      if (Object.keys(cleaned).length > 0) {
        await updateTicket({ id, ...cleaned }).unwrap();
      }

      const currentIds = new Set(
        (ticket.ticketAssignments ?? [])
          .map(assignmentToValue)
          .concat(
            ticket.technicianId
              ? [toAssigneeValue("TECHNICIAN", ticket.technicianId)]
              : [],
          )
          .filter(Boolean),
      );
      const nextIds = new Set(nextAssigneeIds);
      const toAdd = [...nextIds].filter((value) => !currentIds.has(value));
      const toRemove = [...currentIds].filter((value) => !nextIds.has(value));

      const removeParsed = parseAssigneeValues(toRemove);
      if (
        removeParsed.technicianIds.length > 0 ||
        removeParsed.userIds.length > 0
      ) {
        await removeTechnician({
          id,
          technicianIds: removeParsed.technicianIds,
          userIds: removeParsed.userIds,
        }).unwrap();
      }

      const addParsed = parseAssigneeValues(toAdd);
      if (addParsed.technicianIds.length > 0 || addParsed.userIds.length > 0) {
        await assignTechnician({
          id,
          technicianIds: addParsed.technicianIds,
          userIds: addParsed.userIds,
        }).unwrap();
      }

      notify("success", {
        message: "Ticket updated successfully",
        description: "Changes have been saved.",
      });

      navigate(`/super-admin/all-calls`);
    } catch (err) {
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <AppLayout>
      <PageShell
        title={`Edit Ticket — ${ticket.ticketNo}`}
        subtitle="Update issue details and priority"
        backPath={`/super-admin/all-calls/${id}`}
      >
        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <div
            style={{
              background: "#fff",
              borderRadius: 14,
              border: "1px solid #e5e7eb",
              padding: 28,
            }}
          >
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="branchId"
                  label={<Text strong>Responsible Branch</Text>}
                  rules={[
                    {
                      required: !ticket.branchId,
                      message: "Choose the branch that will handle this ticket",
                    },
                  ]}
                >
                  <Select
                    placeholder="Choose branch for helpdesk triage"
                    options={(branchRes?.data ?? []).map((branch) => ({
                      value: branch.id,
                      label: branch.code ? `${branch.name} (${branch.code})` : branch.name,
                    }))}
                    disabled={Boolean(ticket.branchId)}
                    loading={areBranchesFetching}
                    notFoundContent={
                      areBranchesUnavailable
                        ? "Branches could not be loaded"
                        : "No active branches available"
                    }
                  />
                </Form.Item>
              </Col>
              {/* Priority */}
              <Col xs={24} md={12}>
                <Form.Item name="priority" label={<Text strong>Priority</Text>}>
                  <Select>
                    <Select.Option value="LOW">
                      <Tag color="blue">Low</Tag>
                    </Select.Option>
                    <Select.Option value="NORMAL">
                      <Tag color="green">Normal</Tag>
                    </Select.Option>
                    <Select.Option value="HIGH">
                      <Tag color="orange">High</Tag>
                    </Select.Option>
                    <Select.Option value="URGENT">
                      <Tag color="red">Urgent</Tag>
                    </Select.Option>
                  </Select>
                </Form.Item>
              </Col>

              {/* Product Category — editable on edit */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="productCategoryId"
                  label={<Text strong>Product Category</Text>}
                  rules={[{ required: true, message: "Required" }]}
                >
                  <Select
                    placeholder="Select category"
                    options={categoryOptions}
                    onChange={handleCategoryChange}
                  />
                </Form.Item>
              </Col>

              {/* Other Product — shown only when category isOther */}
              {isOtherCategory && (
                <Col xs={24} md={12}>
                  <Form.Item
                    name="otherProduct"
                    label={<Text strong>Specify Product</Text>}
                    rules={[{ required: true, message: "Required" }]}
                  >
                    <Input placeholder="What specific product?" />
                  </Form.Item>
                </Col>
              )}

              {/* Issue Brief */}
              <Col span={24}>
                <Form.Item
                  name="issueBrief"
                  label={<Text strong>Issue Summary</Text>}
                  rules={[{ required: true }, { min: 5 }, { max: 100 }]}
                >
                  <Input maxLength={100} showCount />
                </Form.Item>
              </Col>

              {/* Serial Number + inline warranty banner */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="serialNumber"
                  label={<Text strong>Serial Number</Text>}
                  tooltip="Warranty is re-checked automatically when you change the serial"
                >
                  <Input
                    prefix={<BarcodeOutlined style={{ color: "#9ca3af" }} />}
                    suffix={
                      isLookingUp ? (
                        <Spin
                          indicator={
                            <LoadingOutlined
                              style={{ fontSize: 14, color: BRAND }}
                              spin
                            />
                          }
                        />
                      ) : null
                    }
                    placeholder="Optional"
                    value={serial}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSerial(val);
                      form.setFieldValue("serialNumber", val);
                      if (!val) setWarrantyResult(null);
                    }}
                    allowClear
                    onClear={() => {
                      setSerial("");
                      setWarrantyResult(null);
                    }}
                  />
                </Form.Item>

                <WarrantyBanner
                  data={warrantyResult !== "NOT_FOUND" ? warrantyResult : null}
                  isLoading={isLookingUp}
                  notFound={warrantyResult === "NOT_FOUND"}
                />
              </Col>

              {/* Service Location */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="serviceLocation"
                  label={<Text strong>Service Location</Text>}
                >
                  <Input placeholder="City / address" />
                </Form.Item>
              </Col>

              {/* Secondary Phone */}
              <Col xs={24} md={12}>
                <Form.Item
                  name="secondaryPhone"
                  label={<Text strong>On-Site Phone</Text>}
                  rules={[
                    { pattern: /^[6-9]\d{9}$/, message: "Invalid number" },
                  ]}
                >
                  <Input placeholder="10-digit mobile" maxLength={10} />
                </Form.Item>
              </Col>

              <Col span={24}>
                <Form.Item
                  name="technicianIds"
                  label={<Text strong>Assigned Technician(s) / Super Admin</Text>}
                  rules={[
                    {
                      required: Boolean(ticket.branchId),
                      type: "array",
                      min: 1,
                      message: "Select at least one assignee",
                    },
                  ]}
                >
                  <TechnicianOptionsSelect
                    includeSuperAdmins
                    branchId={selectedBranchId}
                    extraOptions={(ticket.ticketAssignments ?? [])
                      .map((a) =>
                        a.userId
                          ? {
                              id: a.userId,
                              type: "USER",
                              name: a.user?.name,
                              email: a.user?.email,
                            }
                          : {
                              id: a.technicianId,
                              type: "TECHNICIAN",
                              fullName: a.technician?.fullName,
                              techId: a.technician?.techId,
                              email: a.technician?.email,
                            },
                      )
                      .filter((p) => p.id)}
                    placeholder="Search technicians or Super Admins"
                  />
                </Form.Item>
              </Col>

              {/* Description */}
              <Col span={24}>
                <Form.Item
                  name="description"
                  label={<Text strong>Description</Text>}
                  rules={[{ min: 10 }, { max: 1000 }]}
                >
                  <Input.TextArea
                    rows={4}
                    maxLength={500}
                    showCount
                    placeholder="Additional details…"
                  />
                </Form.Item>
              </Col>
            </Row>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 20,
                borderTop: "1px solid #f3f4f6",
                paddingTop: 20,
              }}
            >
              <Button onClick={() => navigate(`/super-admin/all-calls/${id}`)}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isSaving}
                icon={<SaveOutlined />}
                style={{ background: BRAND, borderColor: BRAND, minWidth: 140 }}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
