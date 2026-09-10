import React, { useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Form,
  Input,
  Modal,
  Row,
  Steps,
  Switch,
  Tag,
  Typography,
} from "antd";
import {
  LinkOutlined,
  PlusOutlined,
  ShareAltOutlined,
} from "@ant-design/icons";
import { useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import PageActionBar from "@components/PageActionBar";
import {
  useCreateLeadCampaignMutation,
  useListLeadCampaignsQuery,
  useUpdateLeadCampaignMutation,
} from "@redux/api/leadApi";
import { useNotifier } from "@components/NotificationProvider";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { leadsBasePath } from "@helpers/portalPaths";
import {
  LEADS_ACCENT,
  ShareLinksModal,
  publicLeadUrl,
  useCopyLink,
} from "./leadUi";
import { getPublicAppOrigin } from "@helpers/publicOrigin";

const { Text, Title, Paragraph } = Typography;

function slugify(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export default function LeadCampaigns() {
  const { pathname } = useLocation();
  const base = leadsBasePath(pathname);
  const notify = useNotifier();
  const copyText = useCopyLink();
  const user = useSelector((s) => s.auth?.user);
  const canManageGlobalCampaigns = Boolean(
    user?.isSystemAdmin || user?.canViewAllBranches,
  );
  const { can } = useModulePermission();
  const canCreate = can(MODULE.LEADS, "create");
  const canEdit = can(MODULE.LEADS, "edit");

  const { data, isFetching } = useListLeadCampaignsQuery({});
  const [createCampaign, { isLoading: creating }] =
    useCreateLeadCampaignMutation();
  const [updateCampaign] = useUpdateLeadCampaignMutation();
  const [open, setOpen] = useState(false);
  const [linksCampaign, setLinksCampaign] = useState(null);
  const [form] = Form.useForm();
  const watchedSlug = Form.useWatch("slug", form);
  const watchedName = Form.useWatch("name", form);

  const rows = useMemo(() => {
    const list = data?.data ?? data ?? [];
    return Array.isArray(list) ? list : [];
  }, [data]);

  const origin = getPublicAppOrigin();
  const previewSlug = watchedSlug || slugify(watchedName) || "your-slug";

  const onCreate = async (values) => {
    try {
      const created = await createCampaign({
        name: values.name,
        slug: values.slug || slugify(values.name),
        isActive: values.isActive !== false,
      }).unwrap();
      const campaign = created?.data ?? created;
      notify("success", { message: "Campaign ready — copy your links" });
      setOpen(false);
      form.resetFields();
      if (campaign?.slug) setLinksCampaign(campaign);
    } catch (err) {
      notify("error", {
        message:
          err?.messages?.[0] ||
          err?.message ||
          err?.data?.message ||
          "Create failed",
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Campaigns"
        subtitle="Create a slug once, then share platform-specific lead forms"
        backPath={base}
        extra={
          <PageActionBar>
            {canCreate ? (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: LEADS_ACCENT, borderColor: LEADS_ACCENT }}
                onClick={() => setOpen(true)}
              >
                Create campaign
              </Button>
            ) : null}
          </PageActionBar>
        }
      >
        <Card
          size="small"
          style={{
            marginBottom: 16,
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            background: "#f8fafc",
          }}
          styles={{ body: { padding: "16px 18px" } }}
        >
          <Steps
            size="small"
            responsive
            items={[
              {
                title: "Create campaign",
                description: "Name + URL slug",
              },
              {
                title: "Copy links",
                description: "Instagram, Facebook…",
              },
              {
                title: "Collect leads",
                description: "Appear in Leads list",
              },
            ]}
          />
        </Card>

        {rows.length === 0 && !isFetching ? (
          <Card
            style={{
              borderRadius: 16,
              border: "1px dashed #cbd5e1",
              textAlign: "center",
            }}
            styles={{ body: { padding: "48px 24px" } }}
          >
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <Flex vertical gap={4} align="center">
                  <Text strong style={{ fontSize: 16 }}>
                    No campaigns yet
                  </Text>
                  <Text type="secondary">
                    Start with a short campaign slug like <Text code>inbound</Text>{" "}
                    to get shareable links.
                  </Text>
                </Flex>
              }
            >
              {canCreate ? (
                <Button
                  type="primary"
                  size="large"
                  icon={<PlusOutlined />}
                  style={{
                    marginTop: 8,
                    background: LEADS_ACCENT,
                    borderColor: LEADS_ACCENT,
                  }}
                  onClick={() => setOpen(true)}
                >
                  Create your first campaign
                </Button>
              ) : null}
            </Empty>
          </Card>
        ) : (
          <Row gutter={[16, 16]}>
            {rows.map((row) => {
              const igUrl = publicLeadUrl(origin, row.slug, "instagram");
              const leadCount = row._count?.leads ?? 0;
              return (
                <Col xs={24} sm={12} xl={8} key={row.id}>
                  <Card
                    loading={isFetching}
                    hoverable
                    style={{
                      height: "100%",
                      borderRadius: 14,
                      border: row.isActive
                        ? "1px solid #e2e8f0"
                        : "1px solid #f1f5f9",
                      opacity: row.isActive ? 1 : 0.78,
                    }}
                    styles={{ body: { padding: 18 } }}
                  >
                    <Flex vertical gap={14} style={{ height: "100%" }}>
                      <Flex justify="space-between" align="flex-start" gap={8}>
                        <div style={{ minWidth: 0 }}>
                          <Title
                            level={5}
                            style={{ margin: 0, lineHeight: 1.3 }}
                            ellipsis
                          >
                            {row.name}
                          </Title>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            /l/{row.slug}/…
                          </Text>
                        </div>
                        <Tag color={row.isActive ? "success" : "default"}>
                          {row.isActive ? "Active" : "Off"}
                        </Tag>
                      </Flex>

                      <Flex gap={16}>
                        <div>
                          <Text
                            type="secondary"
                            style={{ fontSize: 11, display: "block" }}
                          >
                            Leads
                          </Text>
                          <Text strong style={{ fontSize: 20 }}>
                            {leadCount}
                          </Text>
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <Text
                            type="secondary"
                            style={{ fontSize: 11, display: "block" }}
                          >
                            Instagram link
                          </Text>
                          <Paragraph
                            ellipsis
                            style={{ margin: 0, fontSize: 12 }}
                            copyable={{ text: igUrl }}
                          >
                            {igUrl}
                          </Paragraph>
                        </div>
                      </Flex>

                      <Flex gap={8} wrap="wrap" style={{ marginTop: "auto" }}>
                        <Button
                          type="primary"
                          icon={<ShareAltOutlined />}
                          style={{
                            background: LEADS_ACCENT,
                            borderColor: LEADS_ACCENT,
                            flex: 1,
                            minWidth: 140,
                          }}
                          onClick={() => setLinksCampaign(row)}
                        >
                          Share links
                        </Button>
                        <Button
                          icon={<LinkOutlined />}
                          onClick={() => copyText(igUrl, "Instagram link copied")}
                        >
                          IG
                        </Button>
                        {canEdit &&
                        (row.branchId || canManageGlobalCampaigns) ? (
                          <Switch
                            checkedChildren="On"
                            unCheckedChildren="Off"
                            checked={row.isActive}
                            onChange={async (checked) => {
                              try {
                                await updateCampaign({
                                  id: row.id,
                                  isActive: checked,
                                }).unwrap();
                              } catch (err) {
                                notify("error", {
                                  message:
                                    err?.messages?.[0] ||
                                    err?.message ||
                                    "Update failed",
                                });
                              }
                            }}
                          />
                        ) : null}
                      </Flex>
                    </Flex>
                  </Card>
                </Col>
              );
            })}
          </Row>
        )}

        <Modal
          title="Create campaign"
          open={open}
          onCancel={() => {
            setOpen(false);
            form.resetFields();
          }}
          onOk={() => form.submit()}
          confirmLoading={creating}
          okText="Create & show links"
          okButtonProps={{
            style: { background: LEADS_ACCENT, borderColor: LEADS_ACCENT },
          }}
          destroyOnClose
          width={480}
        >
          <Paragraph type="secondary" style={{ marginTop: 0 }}>
            Your public forms will look like:
          </Paragraph>
          <div
            style={{
              marginBottom: 16,
              padding: "10px 12px",
              borderRadius: 8,
              background: "#f0f9ff",
              border: "1px solid #bae6fd",
              fontFamily: "ui-monospace, monospace",
              fontSize: 12,
              wordBreak: "break-all",
            }}
          >
            {origin}/l/{previewSlug}/instagram
          </div>
          <Form
            form={form}
            layout="vertical"
            onFinish={onCreate}
            initialValues={{
              isActive: true,
              name: "",
              slug: "",
            }}
          >
            <Form.Item
              name="name"
              label="Campaign name"
              rules={[{ required: true, whitespace: true }]}
            >
              <Input
                maxLength={120}
                placeholder="e.g. Website inbound"
                onBlur={(e) => {
                  if (!form.getFieldValue("slug")) {
                    form.setFieldValue("slug", slugify(e.target.value));
                  }
                }}
              />
            </Form.Item>
            <Form.Item
              name="slug"
              label="URL slug"
              rules={[
                { required: true },
                {
                  pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                  message: "Use lowercase letters, numbers, hyphens",
                },
              ]}
              extra="Keep it short — used in every share link"
            >
              <Input
                maxLength={60}
                placeholder="inbound"
                onChange={(e) => {
                  const next = slugify(e.target.value);
                  if (e.target.value !== next) {
                    form.setFieldValue("slug", next);
                  }
                }}
              />
            </Form.Item>
            <Form.Item
              name="isActive"
              label="Active (accepting submissions)"
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Form>
        </Modal>

        <ShareLinksModal
          campaign={linksCampaign}
          open={Boolean(linksCampaign)}
          onClose={() => setLinksCampaign(null)}
          origin={origin}
        />
      </PageShell>
    </AppLayout>
  );
}
