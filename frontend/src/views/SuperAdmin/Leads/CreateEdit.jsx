import React, { useEffect, useMemo } from "react";
import {
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Form,
  Input,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import dayjs from "dayjs";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import AssigneeSelect from "@components/ExpenseWorkflowPanel/AssigneeSelect";
import {
  useAssignLeadMutation,
  useCreateLeadMutation,
  useGetLeadQuery,
  useListLeadCampaignsQuery,
  useUpdateLeadMutation,
} from "@redux/api/leadApi";
import { useNotifier } from "@components/NotificationProvider";
import { leadsBasePath } from "@helpers/portalPaths";
import {
  decodeAssigneeValue,
  encodeAssigneeValue,
} from "@constants/expenseWorkflow";
import {
  LEAD_STATUS_COLORS,
  LEAD_STATUS_OPTIONS,
  assigneeLabel,
  creatorLabel,
  hasUtm,
  utmEntries,
} from "./leadConstants";
import { LEADS_ACCENT, PlatformChip } from "./leadUi";
import {
  contactPhoneRules,
  normalizeContactPhone,
} from "@helpers/phone";

const { Text, Paragraph } = Typography;

function MetaPanel({ lead }) {
  if (!lead?.id) return null;
  const utms = utmEntries(lead);

  return (
    <Card
      title="Lead information"
      size="small"
      style={{ borderRadius: 14, border: "1px solid #e2e8f0", position: "sticky", top: 16 }}
      styles={{ body: { padding: 16 } }}
    >
      <Space direction="vertical" size={14} style={{ width: "100%" }}>
        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Status
          </Text>
          <div style={{ marginTop: 4 }}>
            <Tag color={LEAD_STATUS_COLORS[lead.status]}>
              {LEAD_STATUS_OPTIONS.find((o) => o.value === lead.status)?.label ||
                lead.status}
            </Tag>
          </div>
        </div>

        <Descriptions column={1} size="small" colon={false}>
          <Descriptions.Item label="Platform">
            <PlatformChip platform={lead.platform} />
          </Descriptions.Item>
          <Descriptions.Item label="Campaign">
            {lead.campaign ? (
              <Text>
                {lead.campaign.name}{" "}
                <Text type="secondary" style={{ fontSize: 12 }}>
                  ({lead.campaign.slug})
                </Text>
              </Text>
            ) : (
              "—"
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Branch">
            {lead.branch
              ? `${lead.branch.name}${lead.branch.code ? ` (${lead.branch.code})` : ""}`
              : "—"}
          </Descriptions.Item>
          <Descriptions.Item label="Assignee">
            {assigneeLabel(lead) === "—" ? (
              <Tag color="warning" style={{ margin: 0 }}>
                Unassigned
              </Tag>
            ) : (
              assigneeLabel(lead)
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Created by">
            {creatorLabel(lead)}
          </Descriptions.Item>
          <Descriptions.Item label="Created">
            {lead.createdAt
              ? dayjs(lead.createdAt).format("DD MMM YYYY, HH:mm")
              : "—"}
          </Descriptions.Item>
          <Descriptions.Item label="Updated">
            {lead.updatedAt
              ? dayjs(lead.updatedAt).format("DD MMM YYYY, HH:mm")
              : "—"}
          </Descriptions.Item>
        </Descriptions>

        {(lead.address || lead.notes) && (
          <>
            <Divider style={{ margin: "4px 0" }} />
            {lead.address ? (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Address
                </Text>
                <Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                  {lead.address}
                </Paragraph>
              </div>
            ) : null}
            {lead.notes ? (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Message / notes
                </Text>
                <Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                  {lead.notes}
                </Paragraph>
              </div>
            ) : null}
          </>
        )}

        {hasUtm(lead) ? (
          <>
            <Divider style={{ margin: "4px 0" }} />
            <Text strong style={{ fontSize: 13 }}>
              Marketing attribution (UTM)
            </Text>
            <Descriptions column={1} size="small" colon={false}>
              {utms.map((u) => (
                <Descriptions.Item key={u.label} label={u.label}>
                  {u.value}
                </Descriptions.Item>
              ))}
            </Descriptions>
          </>
        ) : null}

        <div>
          <Text type="secondary" style={{ fontSize: 11 }}>
            Lead ID
          </Text>
          <Paragraph
            copyable
            style={{ marginBottom: 0, fontSize: 12, fontFamily: "monospace" }}
          >
            {lead.id}
          </Paragraph>
        </div>
      </Space>
    </Card>
  );
}

export default function LeadCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = leadsBasePath(pathname);
  const notify = useNotifier();

  const { data: leadRes, isFetching } = useGetLeadQuery(id, { skip: !isEdit });
  const { data: campaignsRes } = useListLeadCampaignsQuery({ isActive: "true" });
  const [createLead, { isLoading: creating }] = useCreateLeadMutation();
  const [updateLead, { isLoading: updating }] = useUpdateLeadMutation();
  const [assignLead] = useAssignLeadMutation();

  const lead = leadRes?.data ?? leadRes;
  const campaigns = (() => {
    const rows = campaignsRes?.data ?? campaignsRes ?? [];
    return (Array.isArray(rows) ? rows : []).map((c) => ({
      value: c.id,
      label: `${c.name} (${c.slug})`,
    }));
  })();

  const assigneeSeedOptions = useMemo(() => {
    if (!lead?.id) return [];
    const label = assigneeLabel(lead);
    if (label === "—") return [];
    if (lead.assigneeUserId) {
      return [
        {
          value: encodeAssigneeValue("USER", lead.assigneeUserId),
          label,
        },
      ];
    }
    if (lead.assigneeTechId) {
      return [
        {
          value: encodeAssigneeValue("TECHNICIAN", lead.assigneeTechId),
          label,
        },
      ];
    }
    return [];
  }, [lead]);

  useEffect(() => {
    if (!isEdit || !lead?.id) return;
    form.setFieldsValue({
      companyName: lead.companyName,
      contactName: lead.contactName,
      email: lead.email,
      phone: lead.phone,
      city: lead.city,
      address: lead.address,
      notes: lead.notes,
      campaignId: lead.campaignId,
      status: lead.status,
      assignee: lead.assigneeUserId
        ? encodeAssigneeValue("USER", lead.assigneeUserId)
        : lead.assigneeTechId
          ? encodeAssigneeValue("TECHNICIAN", lead.assigneeTechId)
          : undefined,
    });
  }, [isEdit, lead, form]);

  const onFinish = async (values) => {
    const decoded = decodeAssigneeValue(values.assignee);
    const body = {
      companyName: values.companyName,
      contactName: values.contactName,
      email: values.email,
      phone: normalizeContactPhone(values.phone),
      city: values.city,
      address: values.address || null,
      notes: values.notes || null,
      campaignId: values.campaignId || null,
      status: values.status,
      ...(decoded && !isEdit
        ? { assigneeType: decoded.assigneeType, assigneeId: decoded.assigneeId }
        : {}),
    };

    try {
      if (isEdit) {
        const { assigneeType: _a, assigneeId: _b, ...patch } = body;
        await updateLead({ id, ...patch }).unwrap();
        const hadAssignee = Boolean(
          lead?.assigneeUserId || lead?.assigneeTechId,
        );
        if (decoded) {
          await assignLead({ id, ...decoded }).unwrap();
        } else if (hadAssignee) {
          await assignLead({ id }).unwrap();
        }
        notify("success", { message: "Lead updated" });
      } else {
        await createLead(body).unwrap();
        notify("success", { message: "Lead created" });
      }
      navigate(base);
    } catch (err) {
      notify("error", {
        message:
          err?.messages?.[0] ||
          err?.message ||
          err?.data?.message ||
          "Save failed",
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title={
          isEdit
            ? lead?.companyName
              ? `Lead — ${lead.companyName}`
              : "Edit lead"
            : "New lead"
        }
        subtitle={
          isEdit
            ? [lead?.contactName, lead?.city].filter(Boolean).join(" · ") ||
              "Contact, pipeline, and source details"
            : "Add a lead manually when it did not come from a campaign link"
        }
        backPath={base}
      >
        <Row gutter={[20, 20]}>
          <Col xs={24} lg={isEdit ? 15 : 24} xl={isEdit ? 16 : 24}>
            <Card
              loading={isEdit && isFetching}
              style={{
                borderRadius: 14,
                border: "1px solid #e2e8f0",
                maxWidth: isEdit ? "100%" : 760,
              }}
              styles={{ body: { padding: 24 } }}
            >
              <Form
                form={form}
                layout="vertical"
                onFinish={onFinish}
                initialValues={{ status: "NEW" }}
                requiredMark
                scrollToFirstError
              >
                <Text strong style={{ display: "block", marginBottom: 12 }}>
                  Contact details
                </Text>
                <Row gutter={16}>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="companyName"
                      label="Company name"
                      rules={[{ required: true, whitespace: true }]}
                    >
                      <Input
                        maxLength={200}
                        placeholder="Company / organization"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="contactName"
                      label="Contact name"
                      rules={[{ required: true, whitespace: true }]}
                    >
                      <Input maxLength={120} placeholder="Full name" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="email"
                      label="Email"
                      rules={[{ required: true, type: "email" }]}
                    >
                      <Input
                        type="email"
                        maxLength={120}
                        placeholder="name@company.com"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="phone"
                      label="Phone"
                      rules={contactPhoneRules(true)}
                      normalize={(v) =>
                        String(v ?? "")
                          .replace(/[^\d+\s().-]/g, "")
                          .slice(0, 32)
                      }
                      extra="Any country — include +country code when needed"
                    >
                      <Input
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="+91 98765 43210"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="city"
                      label="City"
                      rules={[{ required: true, whitespace: true }]}
                    >
                      <Input maxLength={100} placeholder="City" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item name="campaignId" label="Campaign">
                      <Select
                        allowClear
                        options={campaigns}
                        placeholder="Optional — link to a campaign"
                        showSearch
                        optionFilterProp="label"
                      />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item name="address" label="Address">
                      <Input.TextArea
                        rows={2}
                        maxLength={500}
                        placeholder="Street / area (optional)"
                        showCount
                      />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item name="notes" label="Notes / message">
                      <Input.TextArea
                        rows={3}
                        maxLength={2000}
                        placeholder="Context, requirements, follow-up notes…"
                        showCount
                      />
                    </Form.Item>
                  </Col>
                </Row>

                <Divider style={{ margin: "8px 0 20px" }} />

                <Text strong style={{ display: "block", marginBottom: 12 }}>
                  Pipeline
                </Text>
                <Row gutter={16}>
                  <Col xs={24} md={12}>
                    <Form.Item name="status" label="Status">
                      <Select options={LEAD_STATUS_OPTIONS} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item name="assignee" label="Assignee">
                      <AssigneeSelect
                        allowClear
                        placeholder="Search technician or admin…"
                        style={{ width: "100%" }}
                        seedOptions={assigneeSeedOptions}
                      />
                    </Form.Item>
                  </Col>
                </Row>

                <Space style={{ marginTop: 8 }}>
                  <Button onClick={() => navigate(base)}>Cancel</Button>
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={creating || updating}
                    style={{
                      background: LEADS_ACCENT,
                      borderColor: LEADS_ACCENT,
                    }}
                  >
                    {isEdit ? "Save changes" : "Create lead"}
                  </Button>
                </Space>
              </Form>
            </Card>
          </Col>

          {isEdit ? (
            <Col xs={24} lg={9} xl={8}>
              <MetaPanel lead={lead} />
            </Col>
          ) : null}
        </Row>
      </PageShell>
    </AppLayout>
  );
}
