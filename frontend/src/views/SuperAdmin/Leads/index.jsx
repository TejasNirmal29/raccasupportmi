import React, { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Empty,
  Flex,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  ClearOutlined,
  EditOutlined,
  EyeOutlined,
  LinkOutlined,
  PlusOutlined,
  SearchOutlined,
  ShareAltOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useNavigate, useLocation } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import AssigneeSelect from "@components/ExpenseWorkflowPanel/AssigneeSelect";
import {
  useListLeadsQuery,
  useListLeadCampaignsQuery,
  useAssignLeadMutation,
  useUpdateLeadMutation,
} from "@redux/api/leadApi";
import { useNotifier } from "@components/NotificationProvider";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { leadsBasePath, portalHomePath } from "@helpers/portalPaths";
import {
  decodeAssigneeValue,
  encodeAssigneeValue,
} from "@constants/expenseWorkflow";
import {
  LEAD_PLATFORM_LABELS,
  LEAD_STATUS_COLORS,
  LEAD_STATUS_OPTIONS,
  assigneeLabel,
} from "./leadConstants";
import {
  LEADS_ACCENT,
  PlatformChip,
  ShareLinksModal,
  publicLeadUrl,
} from "./leadUi";
import { getPublicAppOrigin } from "@helpers/publicOrigin";

const { Text } = Typography;

export default function LeadsList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = leadsBasePath(pathname);
  const homePath = portalHomePath(pathname);
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.LEADS, "create");
  const canEdit = can(MODULE.LEADS, "edit");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [status, setStatus] = useState();
  const [platform, setPlatform] = useState();
  const [campaignId, setCampaignId] = useState();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [assignLeadRow, setAssignLeadRow] = useState(null);
  const [assigneeValue, setAssigneeValue] = useState();
  const [linksCampaign, setLinksCampaign] = useState(null);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status: status || undefined,
      platform: platform || undefined,
      campaignId: campaignId || undefined,
    }),
    [page, limit, debouncedSearch, status, platform, campaignId],
  );

  const { data: response, isFetching } = useListLeadsQuery(params);
  const { data: campaignsRes } = useListLeadCampaignsQuery({});
  const [assignLead, { isLoading: assigning }] = useAssignLeadMutation();
  const [updateLead] = useUpdateLeadMutation();

  const payload = response?.data ?? response;
  const rows = payload?.data ?? [];
  const total = payload?.total ?? 0;

  const campaigns = useMemo(() => {
    const list = campaignsRes?.data ?? campaignsRes ?? [];
    return Array.isArray(list) ? list : [];
  }, [campaignsRes]);

  const activeCampaigns = useMemo(
    () => campaigns.filter((c) => c.isActive),
    [campaigns],
  );

  const primaryCampaign = activeCampaigns[0] || campaigns[0] || null;
  const origin = getPublicAppOrigin();
  const hasFilters = Boolean(search || status || platform || campaignId);

  const openAssign = (row) => {
    setAssignLeadRow(row);
    if (row.assigneeUserId) {
      setAssigneeValue(encodeAssigneeValue("USER", row.assigneeUserId));
    } else if (row.assigneeTechId) {
      setAssigneeValue(encodeAssigneeValue("TECHNICIAN", row.assigneeTechId));
    } else {
      setAssigneeValue(undefined);
    }
  };

  const submitAssign = async () => {
    const decoded = decodeAssigneeValue(assigneeValue);
    if (!decoded) {
      notify("error", { message: "Select an assignee" });
      return;
    }
    try {
      await assignLead({ id: assignLeadRow.id, ...decoded }).unwrap();
      notify("success", { message: "Lead assigned" });
      setAssignLeadRow(null);
    } catch (err) {
      notify("error", {
        message:
          err?.messages?.[0] ||
          err?.message ||
          err?.data?.message ||
          "Assign failed",
      });
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatus(undefined);
    setPlatform(undefined);
    setCampaignId(undefined);
    setPage(1);
  };

  const columns = [
    {
      title: "Company",
      dataIndex: "companyName",
      key: "companyName",
      render: (v, row) => (
        <Flex vertical gap={2}>
          <Button
            type="link"
            style={{
              padding: 0,
              height: "auto",
              fontWeight: 600,
              color: "#0f172a",
            }}
            onClick={() => navigate(`${base}/${row.id}/edit`)}
          >
            {v}
          </Button>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.contactName}
            {row.city ? ` · ${row.city}` : ""}
          </Text>
        </Flex>
      ),
    },
    {
      title: "Contact",
      key: "contact",
      width: 180,
      render: (_, row) => (
        <Flex vertical gap={2}>
          <a href={`tel:${row.phone}`} style={{ fontSize: 13 }}>
            {row.phone}
          </a>
          <a
            href={`mailto:${row.email}`}
            style={{ fontSize: 12, color: "#64748b" }}
          >
            {row.email}
          </a>
        </Flex>
      ),
    },
    {
      title: "Source",
      key: "source",
      width: 168,
      render: (_, row) => (
        <Flex vertical gap={4} align="flex-start">
          <PlatformChip platform={row.platform} />
          <Text type="secondary" style={{ fontSize: 11 }}>
            {row.campaign?.name || "No campaign"}
          </Text>
          {row.branch?.name ? (
            <Text type="secondary" style={{ fontSize: 11 }}>
              {row.branch.name}
            </Text>
          ) : null}
        </Flex>
      ),
    },
    {
      title: "Notes",
      dataIndex: "notes",
      key: "notes",
      width: 160,
      ellipsis: true,
      render: (v) =>
        v ? (
          <Tooltip title={v}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {v}
            </Text>
          </Tooltip>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 140,
      render: (v, row) =>
        canEdit ? (
          <Select
            size="small"
            variant="borderless"
            style={{
              width: 128,
              background: "#f8fafc",
              borderRadius: 6,
            }}
            value={v}
            options={LEAD_STATUS_OPTIONS}
            onClick={(e) => e.stopPropagation()}
            onChange={async (next) => {
              try {
                await updateLead({ id: row.id, status: next }).unwrap();
              } catch (err) {
                notify("error", {
                  message:
                    err?.messages?.[0] ||
                    err?.message ||
                    "Status update failed",
                });
              }
            }}
          />
        ) : (
          <Tag color={LEAD_STATUS_COLORS[v]}>
            {LEAD_STATUS_OPTIONS.find((o) => o.value === v)?.label || v}
          </Tag>
        ),
    },
    {
      title: "Assignee",
      key: "assignee",
      width: 150,
      render: (_, row) => {
        const label = assigneeLabel(row);
        if (label === "—") {
          return (
            <Tag style={{ margin: 0, color: "#b45309", background: "#fffbeb" }}>
              Unassigned
            </Tag>
          );
        }
        return <Text style={{ fontSize: 13 }}>{label}</Text>;
      },
    },
    {
      title: "Created",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 110,
      render: (v) => (
        <Tooltip title={v ? dayjs(v).format("DD MMM YYYY HH:mm") : undefined}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {v ? dayjs(v).format("DD MMM YYYY") : "—"}
          </Text>
        </Tooltip>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 110,
      fixed: "right",
      render: (_, row) => (
        <Space size={0} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Open">
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => navigate(`${base}/${row.id}/edit`)}
            />
          </Tooltip>
          {canEdit ? (
            <Tooltip title="Assign">
              <Button
                type="text"
                size="small"
                icon={<UserAddOutlined />}
                onClick={() => openAssign(row)}
              />
            </Tooltip>
          ) : null}
          {canEdit ? (
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={() => navigate(`${base}/${row.id}/edit`)}
              />
            </Tooltip>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Leads"
        subtitle="Inbound enquiries from campaigns and manual entry"
        backPath={homePath}
        extra={
          <PageActionBar>
            <Button
              icon={<ShareAltOutlined />}
              onClick={() => navigate(`${base}/campaigns`)}
            >
              Campaigns
            </Button>
            {canCreate ? (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: LEADS_ACCENT, borderColor: LEADS_ACCENT }}
                onClick={() => navigate(`${base}/create`)}
              >
                New lead
              </Button>
            ) : null}
          </PageActionBar>
        }
      >
        {campaigns.length === 0 ? (
          <Alert
            type="info"
            showIcon
            style={{
              marginBottom: 16,
              borderRadius: 12,
              border: `1px solid ${LEADS_ACCENT}33`,
            }}
            message="Set up your first campaign"
            description="Create a campaign slug, then share Instagram / Facebook links so people can submit leads."
            action={
              canCreate ? (
                <Button
                  type="primary"
                  style={{ background: LEADS_ACCENT, borderColor: LEADS_ACCENT }}
                  onClick={() => navigate(`${base}/campaigns`)}
                >
                  Create campaign
                </Button>
              ) : null
            }
          />
        ) : (
          <div
            style={{
              marginBottom: 16,
              padding: "14px 16px",
              borderRadius: 12,
              background:
                "linear-gradient(135deg, #f0f9ff 0%, #ffffff 55%, #f8fafc 100%)",
              border: "1px solid #e2e8f0",
            }}
          >
            <Flex
              justify="space-between"
              align="center"
              gap={12}
              wrap="wrap"
            >
              <Flex vertical gap={2} style={{ minWidth: 0, flex: 1 }}>
                <Text strong style={{ fontSize: 14 }}>
                  Quick share
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {primaryCampaign ? (
                    <>
                      Example:{" "}
                      <Text code style={{ fontSize: 11 }}>
                        {publicLeadUrl(
                          origin,
                          primaryCampaign.slug,
                          "instagram",
                        )}
                      </Text>
                    </>
                  ) : (
                    "Pick a campaign to copy platform links."
                  )}
                </Text>
              </Flex>
              <Space wrap>
                {primaryCampaign ? (
                  <Button
                    type="primary"
                    ghost
                    icon={<LinkOutlined />}
                    onClick={() => setLinksCampaign(primaryCampaign)}
                  >
                    Copy {primaryCampaign.name} links
                  </Button>
                ) : null}
                {activeCampaigns.length > 1 ? (
                  <Select
                    size="middle"
                    placeholder="Other campaign…"
                    style={{ minWidth: 160 }}
                    options={activeCampaigns.map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                    onChange={(id) => {
                      const found = activeCampaigns.find((c) => c.id === id);
                      if (found) setLinksCampaign(found);
                    }}
                  />
                ) : null}
                <Button type="link" onClick={() => navigate(`${base}/campaigns`)}>
                  Manage
                </Button>
              </Space>
            </Flex>
          </div>
        )}

        <FilterBar
          extra={
            hasFilters ? (
              <Button
                type="link"
                danger
                icon={<ClearOutlined />}
                onClick={clearFilters}
              >
                Clear
              </Button>
            ) : null
          }
        >
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: "#94a3b8" }} />}
            placeholder="Search company, name, phone…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            style={{ width: 240 }}
          />
          <Select
            allowClear
            placeholder="Status"
            style={{ width: 140 }}
            value={status}
            options={LEAD_STATUS_OPTIONS}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
          <Select
            allowClear
            placeholder="Platform"
            style={{ width: 150 }}
            value={platform}
            options={Object.entries(LEAD_PLATFORM_LABELS).map(
              ([value, label]) => ({ value, label }),
            )}
            onChange={(v) => {
              setPlatform(v);
              setPage(1);
            }}
          />
          <Select
            allowClear
            placeholder="Campaign"
            style={{ width: 160 }}
            value={campaignId}
            options={campaigns.map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            onChange={(v) => {
              setCampaignId(v);
              setPage(1);
            }}
          />
        </FilterBar>

        <DataTable
          rowKey="id"
          loading={isFetching}
          columns={columns}
          dataSource={rows}
          scroll={{ x: 1100 }}
          onRow={(row) => ({
            onClick: () => navigate(`${base}/${row.id}/edit`),
            style: { cursor: "pointer" },
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  hasFilters
                    ? "No leads match these filters"
                    : "No leads yet — share a campaign link or add one manually"
                }
              >
                {!hasFilters ? (
                  <Space>
                    {primaryCampaign ? (
                      <Button
                        icon={<LinkOutlined />}
                        onClick={() => setLinksCampaign(primaryCampaign)}
                      >
                        Copy share links
                      </Button>
                    ) : null}
                    {canCreate ? (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        style={{
                          background: LEADS_ACCENT,
                          borderColor: LEADS_ACCENT,
                        }}
                        onClick={() => navigate(`${base}/create`)}
                      >
                        New lead
                      </Button>
                    ) : null}
                  </Space>
                ) : (
                  <Button onClick={clearFilters}>Clear filters</Button>
                )}
              </Empty>
            ),
          }}
          pagination={{
            current: page,
            pageSize: limit,
            total,
            showSizeChanger: true,
            showTotal: (t) => `${t} lead${t === 1 ? "" : "s"}`,
            onChange: (p, ps) => {
              setPage(p);
              setLimit(ps);
            },
          }}
        />

        <Modal
          title={
            assignLeadRow
              ? `Assign — ${assignLeadRow.companyName}`
              : "Assign lead"
          }
          open={Boolean(assignLeadRow)}
          onCancel={() => setAssignLeadRow(null)}
          onOk={submitAssign}
          okText="Assign"
          confirmLoading={assigning}
          destroyOnClose
        >
          <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
            Contact: {assignLeadRow?.contactName} · {assignLeadRow?.phone}
          </Text>
          <Form layout="vertical">
            <Form.Item label="Assignee" required>
              <AssigneeSelect
                value={assigneeValue}
                onChange={setAssigneeValue}
                placeholder="Search technician or admin…"
                style={{ width: "100%" }}
                seedOptions={
                  assignLeadRow && assigneeLabel(assignLeadRow) !== "—"
                    ? [
                        {
                          value: assigneeValue,
                          label: assigneeLabel(assignLeadRow),
                        },
                      ]
                    : []
                }
              />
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
