import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  Form,
  Input,
  List,
  Popconfirm,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  Empty,
  Flex,
} from "antd";
import {
  CheckOutlined,
  ClearOutlined,
  ReloadOutlined,
  SearchOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useGetOrgRoleByIdQuery,
  useGetOrgRolesMetaQuery,
  useResetOrgRoleToChartMutation,
  useAssignRoleToEveryoneMutation,
  useUpdateOrgRoleMutation,
} from "@redux/api/orgRoleApi";
import {
  evaluateCrossModuleWarnings,
  formatCrossModuleRule,
} from "@utils/crossModuleGrants";

const { Text } = Typography;
const BRAND = "#be185d";

const ACTION_FIELD = {
  view: "canView",
  create: "canCreate",
  edit: "canEdit",
  approve: "canApprove",
};

const ACTION_LABEL = {
  view: "View",
  create: "Add",
  edit: "Edit",
  approve: "Approve",
};

const ALL_EDIT_ACTIONS = ["view", "create", "edit", "approve"];

function emptyGrant() {
  return {
    canView: false,
    canCreate: false,
    canEdit: false,
    canApprove: false,
    canDelete: false,
  };
}

function grantFromActions(actions, on) {
  if (!on) return emptyGrant();
  const set = new Set(actions);
  return {
    canView: set.has("view"),
    canCreate: set.has("create"),
    canEdit: set.has("edit"),
    canApprove: set.has("approve"),
    canDelete: false,
  };
}

export default function OrgRoleEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [grants, setGrants] = useState({});
  const [dirty, setDirty] = useState(false);
  const [moduleQuery, setModuleQuery] = useState("");

  const { data: metaRes, isLoading: metaLoading } = useGetOrgRolesMetaQuery();
  const meta = metaRes?.data;

  const { data: response, isLoading } = useGetOrgRoleByIdQuery(id, {
    skip: !id,
  });
  const [updateOrgRole, { isLoading: saving }] = useUpdateOrgRoleMutation();
  const [resetToChart, { isLoading: resetting }] =
    useResetOrgRoleToChartMutation();
  const [assignEveryone, { isLoading: assigningAll }] =
    useAssignRoleToEveryoneMutation();

  const role = response?.data;
  const isFieldRole = role?.audience === "TECHNICIAN";

  const metaReady = Boolean(
    meta?.modules?.length &&
      (!isFieldRole || (meta?.techAllowedModules?.length ?? 0) > 0),
  );

  const techAllowed = useMemo(
    () => new Set(meta?.techAllowedModules ?? []),
    [meta],
  );

  const moduleMeta = useMemo(() => {
    const map = {};
    for (const row of meta?.modules ?? []) {
      map[row.module] = {
        label: row.label || row.module,
        actions: Array.isArray(row.actions) ? row.actions : ["view"],
        hint: row.hint || null,
      };
    }
    return map;
  }, [meta]);

  const actionsFor = (module) =>
    moduleMeta[module]?.actions?.length
      ? moduleMeta[module].actions
      : ["view"];

  const editableModules = useMemo(() => {
    const list = (meta?.modules ?? []).map((m) => m.module);
    if (!isFieldRole) return list;
    return list.filter((m) => techAllowed.has(m));
  }, [meta, isFieldRole, techAllowed]);

  useEffect(() => {
    if (!role || !metaReady) return;
    form.setFieldsValue({
      name: role.name,
      code: role.code,
      isActive: role.isActive !== false,
    });
    const map = Object.fromEntries(
      editableModules.map((m) => [m, emptyGrant()]),
    );
    for (const row of role.permissions ?? []) {
      if (!row?.module || !(row.module in map)) continue;
      const allowed = new Set(actionsFor(row.module));
      map[row.module] = {
        canView: allowed.has("view") && Boolean(row.canView),
        canCreate: allowed.has("create") && Boolean(row.canCreate),
        canEdit: allowed.has("edit") && Boolean(row.canEdit),
        canApprove: allowed.has("approve") && Boolean(row.canApprove),
        canDelete: false,
      };
    }
    setGrants(map);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, form, editableModules, meta, metaReady]);

  const setGrant = (module, field, checked) => {
    const allowed = new Set(actionsFor(module));
    const action = Object.entries(ACTION_FIELD).find(([, f]) => f === field)?.[0];
    if (!action || !allowed.has(action)) return;
    setDirty(true);
    setGrants((prev) => ({
      ...prev,
      [module]: {
        ...(prev[module] || emptyGrant()),
        [field]: checked,
        canDelete: false,
        ...(field !== "canView" && checked ? { canView: true } : {}),
        ...(field === "canView" && !checked
          ? {
              canCreate: false,
              canEdit: false,
              canApprove: false,
              canDelete: false,
            }
          : {}),
      },
    }));
  };

  const setRowAll = (module, on) => {
    setDirty(true);
    setGrants((prev) => ({
      ...prev,
      [module]: grantFromActions(actionsFor(module), on),
    }));
  };

  const clearAll = () => {
    setDirty(true);
    setGrants(
      Object.fromEntries(editableModules.map((m) => [m, emptyGrant()])),
    );
  };

  const setGroupAll = (modules, on) => {
    setDirty(true);
    setGrants((prev) => {
      const next = { ...prev };
      for (const module of modules) {
        next[module] = grantFromActions(actionsFor(module), on);
      }
      return next;
    });
  };

  const grantedCount = useMemo(() => {
    return editableModules.filter((m) => {
      const g = grants[m];
      return g?.canView || g?.canCreate || g?.canEdit || g?.canApprove;
    }).length;
  }, [editableModules, grants]);

  const crossModuleRules = meta?.crossModuleGrants ?? [];

  const crossModuleWarnings = useMemo(
    () => evaluateCrossModuleWarnings(grants, crossModuleRules),
    [grants, crossModuleRules],
  );

  const apiCrossModuleRules = useMemo(
    () => crossModuleRules.filter((r) => !r.navOnly),
    [crossModuleRules],
  );

  const navCrossModuleRules = useMemo(
    () => crossModuleRules.filter((r) => r.navOnly),
    [crossModuleRules],
  );

  const handleSave = async () => {
    if (!metaReady || editableModules.length === 0) {
      notify("error", {
        message: "Cannot save yet",
        description: "Permission catalog is still loading. Try again in a moment.",
      });
      return;
    }
    try {
      const values = await form.validateFields();
      const permissions = editableModules.map((module) => {
        const allowed = new Set(actionsFor(module));
        const g = grants[module] || emptyGrant();
        return {
          module,
          canView: allowed.has("view") && Boolean(g.canView),
          canCreate: allowed.has("create") && Boolean(g.canCreate),
          canEdit: allowed.has("edit") && Boolean(g.canEdit),
          canApprove: allowed.has("approve") && Boolean(g.canApprove),
          canDelete: false,
        };
      });
      await updateOrgRole({
        id,
        name: values.name?.trim(),
        ...(role?.isSystem ? {} : { code: values.code?.trim().toUpperCase() }),
        isActive: values.isActive !== false,
        permissions,
      }).unwrap();
      notify("success", { message: "Role permissions saved" });
      setDirty(false);
      navigate("/super-admin/roles");
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleGiveToEveryone = async () => {
    try {
      const res = await assignEveryone(id).unwrap();
      const data = res?.data ?? res;
      notify("success", {
        message: "Access given to everyone",
        description: `${data?.assigned ?? 0} people got this role${
          data?.skipped
            ? ` · ${data.skipped} skipped (department does not match)`
            : ""
        }. System admins are left unchanged.`,
      });
    } catch (err) {
      notify("error", {
        message: "Could not assign everyone",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleResetChart = async () => {
    try {
      const res = await resetToChart(id).unwrap();
      notify("success", { message: "Reset to org-chart defaults" });
      const next = res?.data;
      if (next?.permissions) {
        const map = Object.fromEntries(
          editableModules.map((m) => [m, emptyGrant()]),
        );
        for (const row of next.permissions) {
          if (!(row.module in map)) continue;
          const allowed = new Set(actionsFor(row.module));
          map[row.module] = {
            canView: allowed.has("view") && Boolean(row.canView),
            canCreate: allowed.has("create") && Boolean(row.canCreate),
            canEdit: allowed.has("edit") && Boolean(row.canEdit),
            canApprove: allowed.has("approve") && Boolean(row.canApprove),
            canDelete: false,
          };
        }
        setGrants(map);
        setDirty(false);
      }
    } catch (err) {
      notify("error", {
        message: "Reset failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const groups = (meta?.groups ?? [])
    .filter((g) => {
      if (!role?.audience || !g.audiences?.length) return true;
      if (role.audience === "BOTH") return true;
      return g.audiences.includes(role.audience);
    })
    .map((g) => ({
      ...g,
      modules: (g.modules || []).filter((m) => editableModules.includes(m)),
    }))
    .filter((g) => g.modules.length > 0);

  const chartHint = meta?.chartRoles?.find((r) => r.code === role?.code);

  const columns = useMemo(
    () => [
      {
        title: "Module",
        dataIndex: "module",
        key: "module",
        fixed: "left",
        width: 220,
        render: (m) => (
          <div>
            <Text strong style={{ fontSize: 13 }}>
              {moduleMeta[m]?.label || m}
            </Text>
            {moduleMeta[m]?.hint ? (
              <Text
                type="secondary"
                style={{ display: "block", fontSize: 11, marginTop: 2 }}
              >
                {moduleMeta[m].hint}
              </Text>
            ) : null}
          </div>
        ),
      },
      ...ALL_EDIT_ACTIONS.map((action) => ({
        title: ACTION_LABEL[action],
        key: action,
        width: 88,
        align: "center",
        render: (_, row) => {
          const field = ACTION_FIELD[action];
          const allowed = actionsFor(row.module).includes(action);
          if (!allowed) {
            return (
              <Tooltip title="Not used by this module’s API">
                <Checkbox disabled checked={false} />
              </Tooltip>
            );
          }
          return (
            <Checkbox
              checked={Boolean(grants[row.module]?.[field])}
              onChange={(e) => setGrant(row.module, field, e.target.checked)}
            />
          );
        },
      })),
      {
        title: "Quick",
        key: "row",
        width: 88,
        align: "center",
        render: (_, row) => (
          <Space size={0}>
            <Tooltip title="Allow all available actions">
              <Button
                type="text"
                size="small"
                icon={<CheckOutlined />}
                onClick={() => setRowAll(row.module, true)}
              />
            </Tooltip>
            <Tooltip title="Clear this row">
              <Button
                type="text"
                size="small"
                icon={<ClearOutlined />}
                onClick={() => setRowAll(row.module, false)}
              />
            </Tooltip>
          </Space>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grants, moduleMeta],
  );

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Role"
          subtitle="Loading…"
          backPath="/super-admin/roles"
        >
          <Spin size="large" style={{ display: "block", margin: "80px auto" }} />
        </PageShell>
      </AppLayout>
    );
  }

  if (!role) {
    return (
      <AppLayout>
        <PageShell title="Role" backPath="/super-admin/roles">
          <Empty description="Role not found" />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={role.name}
        subtitle={`${role.code}${role.isSystem ? " · Built-in" : ""} · ${grantedCount} module${grantedCount === 1 ? "" : "s"} on`}
        roleTag={isFieldRole ? "Field" : "Office"}
        backPath="/super-admin/roles"
        extra={
          <Space wrap>
            <Popconfirm
              title="Give this access to everyone?"
              description="All matching office users or field technicians get this role. System admins are not changed. Team roles only go to people in the matching department."
              okText="Give to everyone"
              onConfirm={handleGiveToEveryone}
            >
              <Button icon={<TeamOutlined />} loading={assigningAll}>
                Give to everyone
              </Button>
            </Popconfirm>
            {chartHint && (
              <Popconfirm
                title="Reset this role to org-chart defaults?"
                description="Unsaved edits will be replaced."
                onConfirm={handleResetChart}
              >
                <Button icon={<ReloadOutlined />} loading={resetting}>
                  Reset defaults
                </Button>
              </Popconfirm>
            )}
            <Button
              type="primary"
              loading={saving}
              disabled={!metaReady || metaLoading}
              style={{ background: BRAND, borderColor: BRAND }}
              onClick={handleSave}
            >
              {dirty ? "Save changes" : "Save"}
            </Button>
          </Space>
        }
      >
        {dirty ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16, borderRadius: 10 }}
            message="You have unsaved changes"
            action={
              <Button
                size="small"
                type="primary"
                onClick={handleSave}
                loading={saving}
                disabled={!metaReady || metaLoading}
              >
                Save now
              </Button>
            }
          />
        ) : (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 10 }}
            message="Only actions this module uses are editable. Deletes stay System Admin only."
            description={
              isFieldRole
                ? "Field roles only list modules technicians can hold. Grey checkboxes mean that action is not used by the API."
                : meta?.deletePolicy || undefined
            }
          />
        )}

        {!metaReady && !metaLoading ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16, borderRadius: 10 }}
            message="Permission catalog unavailable"
            description="Reload the page. Saving is disabled until module metadata loads."
          />
        ) : null}

        {metaLoading && !metaReady ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 10 }}
            message="Loading permission catalog…"
            description="Save is disabled until modules and actions are ready."
          />
        ) : null}

        {crossModuleWarnings.length > 0 ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16, borderRadius: 10 }}
            message="Cross-module gaps — some features will 403 or stay hidden"
            description={
              <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                {crossModuleWarnings.map((w) => (
                  <li key={w.id} style={{ marginBottom: 6 }}>
                    <Text strong>{w.feature}</Text>
                    {" — missing "}
                    {w.missing.join(", ")}
                    <br />
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {w.hint}
                    </Text>
                  </li>
                ))}
              </ul>
            }
          />
        ) : null}

        {crossModuleRules.length > 0 ? (
          <Collapse
            ghost
            style={{ marginBottom: 16 }}
            items={[
              {
                key: "cross-module",
                label: "Cross-module requirements (reference)",
                children: (
                  <div>
                    {apiCrossModuleRules.length > 0 ? (
                      <>
                        <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
                          API / form flows — grant both sides or the action fails:
                        </Text>
                        <List
                          size="small"
                          dataSource={apiCrossModuleRules}
                          renderItem={(rule) => (
                            <List.Item style={{ paddingLeft: 0, paddingRight: 0 }}>
                              <div>
                                <Text strong>{rule.feature}</Text>
                                <br />
                                <Text style={{ fontSize: 13 }}>
                                  {formatCrossModuleRule(rule)}
                                </Text>
                                <br />
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                  {rule.hint}
                                </Text>
                              </div>
                            </List.Item>
                          )}
                        />
                      </>
                    ) : null}
                    {navCrossModuleRules.length > 0 ? (
                      <>
                        <Text type="secondary" style={{ display: "block", margin: "12px 0 8px" }}>
                          Navigation only:
                        </Text>
                        <List
                          size="small"
                          dataSource={navCrossModuleRules}
                          renderItem={(rule) => (
                            <List.Item style={{ paddingLeft: 0, paddingRight: 0 }}>
                              <div>
                                <Text strong>{rule.feature}</Text>
                                <br />
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                  {rule.hint}
                                </Text>
                              </div>
                            </List.Item>
                          )}
                        />
                      </>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        ) : null}

        <Card style={{ borderRadius: 12, marginBottom: 16 }}>
          <Form form={form} layout="vertical">
            <Flex wrap="wrap" gap={16} align="flex-end">
              <Form.Item
                name="name"
                label="Display name"
                rules={[{ required: true }]}
                style={{ minWidth: 240, marginBottom: 0 }}
              >
                <Input size="large" onChange={() => setDirty(true)} />
              </Form.Item>
              <Form.Item
                name="code"
                label="Code"
                rules={[{ required: true }]}
                style={{ minWidth: 160, marginBottom: 0 }}
              >
                <Input
                  size="large"
                  disabled={Boolean(role.isSystem)}
                  style={{ textTransform: "uppercase" }}
                  onChange={() => setDirty(true)}
                />
              </Form.Item>
              <Form.Item
                name="isActive"
                label="Active"
                valuePropName="checked"
                style={{ marginBottom: 0 }}
              >
                <Switch onChange={() => setDirty(true)} />
              </Form.Item>
              {role.isSystem && <Tag color="geekblue">Built-in</Tag>}
            </Flex>
          </Form>
        </Card>

        <Flex
          justify="space-between"
          align="center"
          wrap="wrap"
          gap={12}
          style={{ marginBottom: 12 }}
        >
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: "#9ca3af" }} />}
            placeholder="Find a module…"
            style={{ maxWidth: 280 }}
            value={moduleQuery}
            onChange={(e) => setModuleQuery(e.target.value)}
          />
          <Space>
            <Button onClick={clearAll}>Clear all modules</Button>
            <Button onClick={() => navigate("/super-admin/roles")}>Back</Button>
          </Space>
        </Flex>

        {(groups.length
          ? groups
          : [{ key: "all", label: "Modules", modules: editableModules }]
        ).map((group) => {
          const q = moduleQuery.trim().toLowerCase();
          const rows = (group.modules || [])
            .filter((module) => {
              if (!q) return true;
              const label = (moduleMeta[module]?.label || module).toLowerCase();
              return label.includes(q) || module.toLowerCase().includes(q);
            })
            .map((module) => ({
              key: module,
              module,
            }));
          if (!rows.length) return null;
          return (
            <Card
              key={group.key}
              title={group.label}
              style={{ borderRadius: 12, marginBottom: 16 }}
              styles={{ body: { padding: 0 } }}
              extra={
                <Space size={4}>
                  <Button
                    type="link"
                    size="small"
                    onClick={() => setGroupAll(group.modules || [], true)}
                  >
                    Allow all
                  </Button>
                  <Button
                    type="link"
                    size="small"
                    onClick={() => setGroupAll(group.modules || [], false)}
                  >
                    Clear
                  </Button>
                </Space>
              }
            >
              {group.hint ? (
                <Text
                  type="secondary"
                  style={{ display: "block", margin: "12px 16px 8px", fontSize: 12 }}
                >
                  {group.hint}
                </Text>
              ) : null}
              <Table
                size="small"
                pagination={false}
                columns={columns}
                dataSource={rows}
                scroll={{ x: 720 }}
              />
            </Card>
          );
        })}
      </PageShell>
    </AppLayout>
  );
}
