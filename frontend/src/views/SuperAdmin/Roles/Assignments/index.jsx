import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  Empty,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Steps,
  Table,
  Tag,
  Typography,
} from "antd";
import {
  CheckCircleOutlined,
  SafetyOutlined,
  UserOutlined,
  ToolOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useAssignActorRoleMutation,
  useAssignRoleToEveryoneMutation,
  useGetActorEffectivePermissionsQuery,
  useGetOrgRoleByIdQuery,
  useListOrgRolesQuery,
  useSetActorOverridesMutation,
} from "@redux/api/orgRoleApi";
import { useListAdminsQuery } from "@redux/api/adminApi";
import { useListTechniciansQuery } from "@redux/api/technicianApi";
import { MODULE, MODULE_ACTIONS, MODULE_LABELS } from "@hooks/useModulePermission";
import {
  checkAdminDepartmentRole,
  isAdminRoleAllowedForDepartment,
  suggestedAdminRoleCode,
} from "@utils/departmentRoleMap";

const { Text, Paragraph, Title } = Typography;
const BRAND = "#be185d";

const ACTION_FIELD = {
  view: "canView",
  create: "canCreate",
  edit: "canEdit",
  approve: "canApprove",
};

const ACTION_SHORT = {
  view: "View",
  create: "Create",
  edit: "Edit",
  approve: "Approve",
};

function emptyOverride(module) {
  return {
    module,
    denyModule: false,
    canView: null,
    canCreate: null,
    canEdit: null,
    canApprove: null,
  };
}

function grantBits(g) {
  if (!g) return [];
  const bits = [];
  if (g.canView) bits.push("View");
  if (g.canCreate) bits.push("Create");
  if (g.canEdit) bits.push("Edit");
  if (g.canApprove) bits.push("Approve");
  return bits;
}

function hasAnyGrant(g) {
  return Boolean(g?.canView || g?.canCreate || g?.canEdit || g?.canApprove);
}

export default function AssignmentsPanel() {
  const notify = useNotifier();
  const [actorType, setActorType] = useState("admin");
  const [actorId, setActorId] = useState(null);
  const [roleId, setRoleId] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 300);
  const [overrides, setOverrides] = useState({});
  const [customizeOpen, setCustomizeOpen] = useState([]);

  const audience = actorType === "admin" ? "ADMIN" : "TECHNICIAN";

  const { data: rolesRes } = useListOrgRolesQuery({
    audience,
    limit: 100,
    isActive: true,
  });

  const { data: adminsRes, isFetching: loadingAdmins } = useListAdminsQuery(
    { page: 1, limit: 50, search: debouncedSearch || undefined },
    { skip: actorType !== "admin" },
  );

  const { data: techsRes, isFetching: loadingTechs } = useListTechniciansQuery(
    { page: 1, limit: 50, search: debouncedSearch || undefined },
    { skip: actorType !== "technician" },
  );

  const effectiveParams =
    actorType === "admin"
      ? actorId
        ? { userId: actorId }
        : undefined
      : actorId
        ? { technicianId: actorId }
        : undefined;

  const { data: effectiveRes, isFetching: loadingEffective } =
    useGetActorEffectivePermissionsQuery(effectiveParams, {
      skip: !effectiveParams,
    });

  const { data: roleDetailRes, isFetching: loadingRoleDetail } =
    useGetOrgRoleByIdQuery(roleId, { skip: !roleId });

  const [assignRole, { isLoading: assigning }] = useAssignActorRoleMutation();
  const [assignEveryone, { isLoading: assigningAll }] =
    useAssignRoleToEveryoneMutation();
  const [saveOverrides, { isLoading: savingOverrides }] =
    useSetActorOverridesMutation();

  const roles = rolesRes?.data?.data ?? [];
  const roleDetail = roleDetailRes?.data ?? roleDetailRes;

  const actorOptions = useMemo(() => {
    if (actorType === "admin") {
      return (adminsRes?.data?.data ?? []).map((a) => ({
        value: a.id,
        label: `${a.name} · ${a.email}${
          a.department?.name ? ` · ${a.department.name}` : ""
        }${a.orgRole?.name ? ` · ${a.orgRole.name}` : ""}`,
        departmentCode: a.department?.code ?? null,
        departmentName: a.department?.name ?? null,
        orgRoleId: a.orgRoleId ?? null,
      }));
    }
    return (techsRes?.data?.data ?? []).map((t) => ({
      value: t.id,
      label: `${t.fullName || t.name} · ${t.techId || t.email}${
        t.orgRole?.name ? ` · ${t.orgRole.name}` : ""
      }`,
      departmentCode: null,
      departmentName: null,
      orgRoleId: t.orgRoleId ?? null,
    }));
  }, [actorType, adminsRes, techsRes]);

  const selectedActor = useMemo(() => {
    return actorOptions.find((o) => o.value === actorId) ?? null;
  }, [actorOptions, actorId]);

  const selectedActorLabel = selectedActor?.label ?? null;

  const effective = effectiveRes?.data;

  const actorDeptCode =
    effective?.department?.code ?? selectedActor?.departmentCode ?? null;
  const actorDeptName =
    effective?.department?.name ?? selectedActor?.departmentName ?? null;

  useEffect(() => {
    setActorId(null);
    setRoleId(null);
    setOverrides({});
    setCustomizeOpen([]);
  }, [actorType]);

  useEffect(() => {
    if (!effective) return;
    setRoleId(effective.orgRoleId ?? effective.resolved?.orgRoleId ?? null);
    const map = {};
    for (const row of effective.overrides ?? []) {
      map[row.module] = {
        module: row.module,
        denyModule: Boolean(row.denyModule),
        canView: row.canView,
        canCreate: row.canCreate,
        canEdit: row.canEdit,
        canApprove: row.canApprove,
      };
    }
    setOverrides(map);
  }, [effective]);

  /** Suggest matching team role when admin has a department but no role yet. */
  useEffect(() => {
    if (actorType !== "admin" || !actorId || roleId) return;
    const deptCode =
      effective?.department?.code ?? selectedActor?.departmentCode ?? null;
    const suggested = suggestedAdminRoleCode(deptCode);
    if (!suggested) return;
    const match = roles.find((r) => r.code === suggested);
    if (match) setRoleId(match.id);
  }, [
    actorType,
    actorId,
    roleId,
    effective?.department?.code,
    selectedActor?.departmentCode,
    roles,
  ]);

  const selectedRoleCode = useMemo(
    () => roles.find((r) => r.id === roleId)?.code ?? null,
    [roles, roleId],
  );

  const pairCheck =
    actorType === "admin"
      ? checkAdminDepartmentRole(actorDeptCode, selectedRoleCode)
      : { ok: true };

  const roleSelectOptions = useMemo(() => {
    return roles.map((r) => ({
      value: r.id,
      label: r.code ? `${r.name} (${r.code})` : r.name,
      disabled:
        actorType === "admin" &&
        !isAdminRoleAllowedForDepartment(actorDeptCode, r.code),
    }));
  }, [roles, actorType, actorDeptCode]);

  const modulesForActor = useMemo(() => {
    if (actorType === "technician") {
      // Portal-backed modules only (Warranty/Attendance/Customers stay API-capable via role
      // chart but have no technician UI yet — hide from Assign & override to avoid confusion).
      return [
        MODULE.TICKETS,
        MODULE.QUOTATIONS,
        MODULE.EXPENSES,
        MODULE.REMINDERS,
        MODULE.PERFORMANCE,
        MODULE.LEAVE,
        MODULE.INVENTORY,
      ];
    }
    return Object.values(MODULE);
  }, [actorType]);

  const rolePermissionMap = useMemo(() => {
    const perms = roleDetail?.permissions ?? [];
    return Object.fromEntries(
      perms.map((p) => [
        p.module,
        {
          canView: p.canView,
          canCreate: p.canCreate,
          canEdit: p.canEdit,
          canApprove: p.canApprove,
        },
      ]),
    );
  }, [roleDetail]);

  const effectiveGrantMap = useMemo(() => {
    const raw = effective?.modulePermissions || effective?.grants || [];
    if (Array.isArray(raw)) {
      return Object.fromEntries(raw.map((r) => [r.module, r]));
    }
    return raw || {};
  }, [effective]);

  /** Preview: role grants merged with local (unsaved) overrides */
  const previewMap = useMemo(() => {
    const out = {};
    for (const module of modulesForActor) {
      const base = rolePermissionMap[module] || {
        canView: false,
        canCreate: false,
        canEdit: false,
        canApprove: false,
      };
      const ov = overrides[module];
      if (ov?.denyModule) {
        out[module] = {
          canView: false,
          canCreate: false,
          canEdit: false,
          canApprove: false,
          denied: true,
        };
        continue;
      }
      out[module] = {
        canView: ov?.canView != null ? ov.canView : Boolean(base.canView),
        canCreate: ov?.canCreate != null ? ov.canCreate : Boolean(base.canCreate),
        canEdit: ov?.canEdit != null ? ov.canEdit : Boolean(base.canEdit),
        canApprove:
          ov?.canApprove != null ? ov.canApprove : Boolean(base.canApprove),
        denied: false,
      };
    }
    return out;
  }, [modulesForActor, rolePermissionMap, overrides]);

  const setOverrideField = (module, field, value) => {
    setOverrides((prev) => {
      const cur = prev[module] || emptyOverride(module);
      return {
        ...prev,
        [module]: {
          ...cur,
          module,
          [field]: value,
        },
      };
    });
  };

  const handleGiveToEveryone = async () => {
    if (!roleId) return;
    try {
      const res = await assignEveryone(roleId).unwrap();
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

  const handleSaveAll = async () => {
    if (!actorId) return;
    if (actorType === "admin" && !pairCheck.ok) {
      notify("error", {
        message: "Department / role mismatch",
        description: pairCheck.message,
      });
      return;
    }
    try {
      await assignRole({
        ...(actorType === "admin"
          ? { userId: actorId }
          : { technicianId: actorId }),
        orgRoleId: roleId || null,
      }).unwrap();

      const payload = Object.values(overrides).filter(
        (row) =>
          row.denyModule ||
          row.canView != null ||
          row.canCreate != null ||
          row.canEdit != null ||
          row.canApprove != null,
      );
      await saveOverrides({
        ...(actorType === "admin"
          ? { userId: actorId }
          : { technicianId: actorId }),
        overrides: payload,
      }).unwrap();

      notify("success", {
        message: "Access saved",
        description: "Role group and personal tweaks applied for this person.",
      });
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const currentStep = !actorId ? 0 : !roleId && !effective?.orgRoleId ? 1 : 2;

  const overrideColumns = [
    {
      title: "Module",
      dataIndex: "module",
      width: 180,
      render: (m) => <Text strong>{MODULE_LABELS[m] || m}</Text>,
    },
    {
      title: "From role",
      key: "group",
      width: 180,
      render: (_, row) => {
        const bits = grantBits(rolePermissionMap[row.module]);
        return bits.length ? (
          <Tag color="blue">{bits.join(" · ")}</Tag>
        ) : (
          <Text type="secondary">None</Text>
        );
      },
    },
    {
      title: "Block module",
      key: "deny",
      width: 100,
      align: "center",
      render: (_, row) => (
        <Checkbox
          checked={Boolean(overrides[row.module]?.denyModule)}
          onChange={(e) =>
            setOverrideField(row.module, "denyModule", e.target.checked)
          }
        />
      ),
    },
    ...MODULE_ACTIONS.filter((a) => a !== "delete").map((action) => ({
      title: ACTION_SHORT[action],
      key: action,
      width: 110,
      align: "center",
      render: (_, row) => {
        const field = ACTION_FIELD[action];
        const val = overrides[row.module]?.[field];
        return (
          <Select
            size="small"
            style={{ width: 96 }}
            value={
              val === null || val === undefined ? "inherit" : val ? "on" : "off"
            }
            disabled={Boolean(overrides[row.module]?.denyModule)}
            onChange={(v) =>
              setOverrideField(
                row.module,
                field,
                v === "inherit" ? null : v === "on",
              )
            }
            options={[
              { value: "inherit", label: "Same as role" },
              { value: "on", label: "Allow" },
              { value: "off", label: "Deny" },
            ]}
          />
        );
      },
    })),
  ];

  return (
    <div>
      <Alert
        type="info"
        showIcon
        icon={<SafetyOutlined />}
        style={{ marginBottom: 16, borderRadius: 12 }}
        message="Give a person a job role, then save"
        description="Most people only need a role group. Open personal tweaks only if this one person should differ from the rest of the team."
      />

      <Steps
        size="small"
        current={currentStep}
        style={{ marginBottom: 20, maxWidth: 720 }}
        items={[
          { title: "Select person" },
          { title: "Choose role group" },
          { title: "Review & save" },
        ]}
      />

      {/* Step 1 — person */}
      <Card
        title={
          <Space>
            {actorType === "admin" ? <UserOutlined /> : <ToolOutlined />}
            <span>Who?</span>
          </Space>
        }
        style={{ borderRadius: 12, marginBottom: 16 }}
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} md={8}>
            <Text type="secondary">Portal</Text>
            <div style={{ marginTop: 8 }}>
              <Radio.Group
                value={actorType}
                onChange={(e) => setActorType(e.target.value)}
                optionType="button"
                buttonStyle="solid"
              >
                <Radio.Button value="admin">Admin</Radio.Button>
                <Radio.Button value="technician">Technician</Radio.Button>
              </Radio.Group>
            </div>
          </Col>
          <Col xs={24} md={16}>
            <Text type="secondary">Person</Text>
            <Select
              showSearch
              allowClear
              style={{ width: "100%", marginTop: 8 }}
              placeholder={
                actorType === "admin"
                  ? "Search admin by name or email…"
                  : "Search technician by name or ID…"
              }
              filterOption={false}
              onSearch={setSearch}
              loading={loadingAdmins || loadingTechs}
              options={actorOptions}
              value={actorId}
              onChange={setActorId}
            />
          </Col>
        </Row>
      </Card>

      {!actorId ? (
        <Empty description="Select a person to continue" />
      ) : loadingEffective ? (
        <Spin style={{ display: "block", margin: "48px auto" }} />
      ) : (
        <>
          {/* Step 2 — role */}
          <Card
            title="Role group"
            style={{ borderRadius: 12, marginBottom: 16 }}
            extra={
              effective?.selfScoped ? (
                <Tag color="purple">Self-scoped data</Tag>
              ) : null
            }
          >
            <Paragraph type="secondary" style={{ marginTop: 0 }}>
              Assigning <Text strong>{selectedActorLabel}</Text>. The role sets
              their default modules. Pick one that matches their job.
            </Paragraph>

            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              style={{ width: "100%", maxWidth: 480, marginBottom: 12 }}
              placeholder="Select a role…"
              value={roleId}
              onChange={setRoleId}
              options={roleSelectOptions}
            />
            {roleId ? (
              <Popconfirm
                title="Give this role to everyone?"
                description="All matching people get this access in one step. Team roles skip people in the wrong department. System admins are not changed."
                okText="Give to everyone"
                onConfirm={handleGiveToEveryone}
              >
                <Button
                  icon={<TeamOutlined />}
                  loading={assigningAll}
                  style={{ marginBottom: 16 }}
                >
                  Give this access to everyone
                </Button>
              </Popconfirm>
            ) : null}

            {actorType === "admin" && (
              <Alert
                type={actorDeptName ? (pairCheck.ok ? "info" : "error") : "warning"}
                showIcon
                style={{ marginBottom: 16, maxWidth: 640 }}
                message={
                  actorDeptName
                    ? `Department: ${actorDeptName}`
                    : "No department on this admin"
                }
                description={
                  !pairCheck.ok
                    ? pairCheck.message
                    : actorDeptName
                      ? "Team roles must match this department. Leadership roles (Site Supervisor, Branch Head, Dept Head, Super Admin) are always allowed."
                      : "Set a department on Super Admin → edit this person before assigning a team role (Service, Sales, …)."
                }
              />
            )}

            {roleId && (
              <Card
                size="small"
                loading={loadingRoleDetail}
                style={{
                  background: "#fdf2f8",
                  borderColor: "#fbcfe8",
                  borderRadius: 10,
                }}
              >
                <Title level={5} style={{ marginTop: 0, color: BRAND }}>
                  {roleDetail?.name || "Role"} includes
                </Title>
                <Paragraph type="secondary" style={{ marginBottom: 12 }}>
                  {roleDetail?.description ||
                    "Modules granted by this role group."}
                </Paragraph>
                <Space wrap size={[8, 8]}>
                  {modulesForActor
                    .filter((m) => hasAnyGrant(rolePermissionMap[m]))
                    .map((m) => (
                      <Tag
                        key={m}
                        icon={<CheckCircleOutlined />}
                        color="magenta"
                      >
                        {MODULE_LABELS[m] || m}:{" "}
                        {grantBits(rolePermissionMap[m]).join(", ")}
                      </Tag>
                    ))}
                  {!modulesForActor.some((m) =>
                    hasAnyGrant(rolePermissionMap[m]),
                  ) &&
                    !loadingRoleDetail && (
                      <Text type="secondary">
                        This role has no modules yet — edit it under the Roles
                        tab.
                      </Text>
                    )}
                </Space>
              </Card>
            )}
          </Card>

          {/* Step 3 — preview + optional customize */}
          <Card
            title="Preview — what they can open"
            style={{ borderRadius: 12, marginBottom: 16 }}
          >
            <Paragraph type="secondary" style={{ marginTop: 0 }}>
              Green = allowed after role + your personal tweaks. Most people need
              only the role — open “Customize for this person” only for
              exceptions.
            </Paragraph>

            <Row gutter={[8, 8]} style={{ marginBottom: 16 }}>
              {modulesForActor.map((m) => {
                const g = previewMap[m];
                const bits = grantBits(g);
                if (g?.denied) {
                  return (
                    <Col key={m} xs={24} sm={12} md={8} lg={6}>
                      <Tag color="error" style={{ width: "100%", padding: 6 }}>
                        {MODULE_LABELS[m]}: blocked
                      </Tag>
                    </Col>
                  );
                }
                if (!bits.length) return null;
                return (
                  <Col key={m} xs={24} sm={12} md={8} lg={6}>
                    <Tag color="success" style={{ width: "100%", padding: 6 }}>
                      {MODULE_LABELS[m]}: {bits.join(", ")}
                    </Tag>
                  </Col>
                );
              })}
              {!modulesForActor.some((m) => hasAnyGrant(previewMap[m])) && (
                <Col span={24}>
                  <Text type="secondary">
                    No modules yet — choose a role group above.
                  </Text>
                </Col>
              )}
            </Row>

            <Collapse
              activeKey={customizeOpen}
              onChange={setCustomizeOpen}
              items={[
                {
                  key: "customize",
                  label: "Customize for this person only (optional)",
                  children: (
                    <>
                      <Alert
                        type="warning"
                        showIcon
                        style={{ marginBottom: 12, borderRadius: 8 }}
                        message="Leave “Same as role” unless this person is an exception"
                        description="Allow = force on · Deny = force off · Block module = remove the whole module for them."
                      />
                      <Table
                        size="small"
                        pagination={false}
                        scroll={{ x: 900 }}
                        columns={overrideColumns}
                        dataSource={modulesForActor.map((module) => ({
                          key: module,
                          module,
                        }))}
                      />
                    </>
                  ),
                },
              ]}
            />

            <div style={{ marginTop: 16, textAlign: "right" }}>
              <Button
                type="primary"
                size="large"
                loading={assigning || savingOverrides}
                disabled={actorType === "admin" && !pairCheck.ok}
                style={{ background: BRAND, borderColor: BRAND }}
                onClick={handleSaveAll}
              >
                Save access for this person
              </Button>
            </div>

            {effective?.orgRoleName && (
              <Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
                Currently saved: {effective.orgRoleName}
                {effective.overridesApplied
                  ? ` · ${effective.overridesApplied} personal override(s)`
                  : " · no personal overrides"}
                {Object.keys(effectiveGrantMap).length
                  ? " · live grants loaded"
                  : ""}
              </Paragraph>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
