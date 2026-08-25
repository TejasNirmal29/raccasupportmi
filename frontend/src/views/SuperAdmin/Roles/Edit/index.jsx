import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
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
import { MODULE_ACTIONS } from "@hooks/useModulePermission";

const { Text } = Typography;
const BRAND = "#be185d";

const ACTION_FIELD = {
  view: "canView",
  create: "canCreate",
  edit: "canEdit",
  approve: "canApprove",
  delete: "canDelete",
};

function emptyGrant() {
  return {
    canView: false,
    canCreate: false,
    canEdit: false,
    canApprove: false,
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

  const { data: metaRes } = useGetOrgRolesMetaQuery();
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
  const moduleLabels = useMemo(() => {
    const map = {};
    for (const row of meta?.modules ?? []) {
      map[row.module] = row.label;
    }
    return map;
  }, [meta]);

  const allModules = useMemo(
    () => (meta?.modules ?? []).map((m) => m.module),
    [meta],
  );

  useEffect(() => {
    if (!role) return;
    form.setFieldsValue({
      name: role.name,
      code: role.code,
      isActive: role.isActive !== false,
    });
    const map = Object.fromEntries(allModules.map((m) => [m, emptyGrant()]));
    for (const row of role.permissions ?? []) {
      if (!row?.module) continue;
      map[row.module] = {
        canView: Boolean(row.canView),
        canCreate: Boolean(row.canCreate),
        canEdit: Boolean(row.canEdit),
        canApprove: Boolean(row.canApprove),
        canDelete: false,
      };
    }
    setGrants(map);
    setDirty(false);
  }, [role, form, allModules]);

  const setGrant = (module, field, checked) => {
    if (field === "canDelete") return;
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
      [module]: on
        ? {
            canView: true,
            canCreate: true,
            canEdit: true,
            canApprove: true,
            canDelete: false,
          }
        : emptyGrant(),
    }));
  };

  const clearAll = () => {
    setDirty(true);
    setGrants(
      Object.fromEntries(allModules.map((m) => [m, emptyGrant()])),
    );
  };

  const setGroupAll = (modules, on) => {
    setDirty(true);
    setGrants((prev) => {
      const next = { ...prev };
      for (const module of modules) {
        next[module] = on
          ? {
              canView: true,
              canCreate: true,
              canEdit: true,
              canApprove: true,
              canDelete: false,
            }
          : emptyGrant();
      }
      return next;
    });
  };

  const grantedCount = useMemo(() => {
    return allModules.filter((m) => {
      const g = grants[m];
      return g?.canView || g?.canCreate || g?.canEdit || g?.canApprove;
    }).length;
  }, [allModules, grants]);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const permissions = allModules.map((module) => ({
        module,
        ...(grants[module] || emptyGrant()),
        canDelete: false,
      }));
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
        const map = Object.fromEntries(allModules.map((m) => [m, emptyGrant()]));
        for (const row of next.permissions) {
          map[row.module] = {
            canView: Boolean(row.canView),
            canCreate: Boolean(row.canCreate),
            canEdit: Boolean(row.canEdit),
            canApprove: Boolean(row.canApprove),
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

  const groups = (meta?.groups ?? []).filter((g) => {
    if (!role?.audience || !g.audiences?.length) return true;
    return (
      g.audiences.includes(role.audience) ||
      g.audiences.includes("BOTH") ||
      role.audience === "BOTH"
    );
  });
  const chartHint = meta?.chartRoles?.find((r) => r.code === role?.code);

  const columns = useMemo(
    () => [
      {
        title: "Module",
        dataIndex: "module",
        key: "module",
        fixed: "left",
        width: 200,
        render: (m) => (
          <Text strong style={{ fontSize: 13 }}>
            {moduleLabels[m] || m}
          </Text>
        ),
      },
      ...MODULE_ACTIONS.filter((a) => a !== "delete").map((action) => ({
        title:
          action === "create"
            ? "Add"
            : action.charAt(0).toUpperCase() + action.slice(1),
        key: action,
        width: 88,
        align: "center",
        render: (_, row) => {
          const field = ACTION_FIELD[action];
          return (
            <Checkbox
              checked={Boolean(grants[row.module]?.[field])}
              onChange={(e) => setGrant(row.module, field, e.target.checked)}
            />
          );
        },
      })),
      {
        title: (
          <Tooltip title="Deletes are System Admin only (org chart rule)">
            <span>Delete</span>
          </Tooltip>
        ),
        key: "delete",
        width: 88,
        align: "center",
        render: () => (
          <Tooltip title="System Admin only — cannot grant via org role">
            <Checkbox checked={false} disabled />
          </Tooltip>
        ),
      },
      {
        title: "Quick",
        key: "row",
        width: 88,
        align: "center",
        render: (_, row) => (
          <Space size={0}>
            <Tooltip title="Allow all on this row">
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
    [grants, moduleLabels],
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
        roleTag={role.audience === "TECHNICIAN" ? "Field" : "Office"}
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
              <Button size="small" type="primary" onClick={handleSave} loading={saving}>
                Save now
              </Button>
            }
          />
        ) : (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 10 }}
            message="Tick what this job can do. Delete stays System Admin only."
          />
        )}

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

        {(groups.length ? groups : [{ key: "all", label: "Modules", modules: allModules }]).map(
          (group) => {
            const q = moduleQuery.trim().toLowerCase();
            const rows = (group.modules || [])
              .filter((module) => {
                if (!q) return true;
                const label = (moduleLabels[module] || module).toLowerCase();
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
          },
        )}
      </PageShell>
    </AppLayout>
  );
}
