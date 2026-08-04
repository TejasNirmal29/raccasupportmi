import React, { useMemo, useState } from "react";
import {
  Input,
  Button,
  Card,
  Tag,
  Modal,
  Form,
  Popconfirm,
  Tooltip,
  Space,
  Tabs,
  Select,
  Alert,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
  SafetyOutlined,
  TeamOutlined,
  UserOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useListOrgRolesQuery,
  useCreateOrgRoleMutation,
  useDeleteOrgRoleMutation,
} from "@redux/api/orgRoleApi";
import AssignmentsPanel from "./Assignments";

const BRAND = "#be185d";

const AUDIENCE_META = {
  ADMIN: { color: "blue", label: "Admin" },
  TECHNICIAN: { color: "purple", label: "Technician" },
  BOTH: { color: "cyan", label: "Both" },
};

function RolesTable({ audience, isSystemAdmin, navigate }) {
  const notify = useNotifier();
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm();

  const { data: response, isFetching } = useListOrgRolesQuery({
    search: debouncedSearch || undefined,
    page,
    limit,
    audience,
  });

  const [createOrgRole, { isLoading: creating }] = useCreateOrgRoleMutation();
  const [deleteOrgRole] = useDeleteOrgRoleMutation();

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const created = await createOrgRole({
        name: values.name?.trim(),
        code: values.code?.trim().toUpperCase(),
        description: values.description?.trim() || null,
        audience,
        permissions: [],
      }).unwrap();
      notify("success", { message: "Role group created" });
      setCreateOpen(false);
      form.resetFields();
      const id = created?.data?.id;
      if (id) navigate(`/super-admin/roles/${id}`);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Create failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteOrgRole(id).unwrap();
      notify("success", { message: "Role deactivated" });
    } catch (err) {
      notify("error", {
        message: "Delete failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const columns = useMemo(
    () => [
      { title: "Name", dataIndex: "name", key: "name" },
      {
        title: "Code",
        dataIndex: "code",
        key: "code",
        width: 140,
        render: (v) => <Tag color="magenta">{v}</Tag>,
      },
      {
        title: "Audience",
        dataIndex: "audience",
        key: "audience",
        width: 120,
        render: (v) => {
          const m = AUDIENCE_META[v] || AUDIENCE_META.ADMIN;
          return <Tag color={m.color}>{m.label}</Tag>;
        },
      },
      {
        title: "Modules",
        dataIndex: "grantedModuleCount",
        key: "grantedModuleCount",
        width: 100,
        render: (v) => <Tag>{v ?? 0}</Tag>,
      },
      {
        title: "Admins",
        dataIndex: "assignedUserCount",
        key: "assignedUserCount",
        width: 80,
        render: (v) => v ?? 0,
      },
      {
        title: "Techs",
        dataIndex: "assignedTechnicianCount",
        key: "assignedTechnicianCount",
        width: 80,
        render: (v) => v ?? 0,
      },
      {
        title: "Type",
        dataIndex: "isSystem",
        key: "isSystem",
        width: 90,
        render: (v) =>
          v ? <Tag color="geekblue">System</Tag> : <Tag>Custom</Tag>,
      },
      {
        title: "Actions",
        key: "actions",
        fixed: "right",
        width: 120,
        onCell: () => ({ onClick: (e) => e.stopPropagation() }),
        render: (_, row) => (
          <Space size="small">
            <Tooltip title="Edit permissions">
              <Button
                type="text"
                size="small"
                icon={<SafetyOutlined />}
                aria-label="Edit role permissions"
                onClick={() => navigate(`/super-admin/roles/${row.id}`)}
              />
            </Tooltip>
            {isSystemAdmin && !row.isSystem && (
              <Popconfirm
                title="Deactivate this role?"
                onConfirm={() => handleDelete(row.id)}
              >
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label="Deactivate role"
                />
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSystemAdmin, navigate],
  );

  return (
    <>
      <Card style={{ marginBottom: 16, borderRadius: 12 }}>
        <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
          <Input.Search
            placeholder="Search name or code…"
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 300 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={{ background: BRAND, borderRadius: 8 }}
            onClick={() => {
              form.resetFields();
              setCreateOpen(true);
            }}
          >
            New {audience === "TECHNICIAN" ? "tech" : "admin"} role
          </Button>
        </Space>
      </Card>

      <Card
        style={{ borderRadius: 12, overflow: "hidden" }}
        styles={{ body: { padding: 0 } }}
      >
        <DataTable
          dataSource={rows}
          columns={columns}
          meta={meta}
          loading={isFetching}
          onChange={(p, l) => {
            setPage(p);
            setLimit(l);
          }}
          onRow={(row) => ({
            onClick: () => navigate(`/super-admin/roles/${row.id}`),
            style: { cursor: "pointer" },
          })}
        />
      </Card>

      <Modal
        open={createOpen}
        title={`New ${audience === "TECHNICIAN" ? "Technician" : "Admin"} Role Group`}
        okText="Create & configure"
        okButtonProps={{
          loading: creating,
          style: { background: BRAND, borderColor: BRAND },
        }}
        onOk={handleCreate}
        onCancel={() => setCreateOpen(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="Name"
            rules={[{ required: true, message: "Enter role name" }]}
          >
            <Input placeholder="e.g. Field Technician" />
          </Form.Item>
          <Form.Item
            name="code"
            label="Code"
            rules={[
              { required: true, message: "Enter a code" },
              {
                pattern: /^[A-Za-z0-9_]{2,32}$/,
                message: "2–32 chars: A-Z, 0-9, _",
              },
            ]}
          >
            <Input
              placeholder="e.g. TECH_FIELD"
              style={{ textTransform: "uppercase" }}
            />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea
              rows={2}
              placeholder="What this group can do"
              maxLength={500}
            />
          </Form.Item>
          <Form.Item label="Audience">
            <Select
              disabled
              value={audience}
              options={[
                { value: "ADMIN", label: "Admin portal" },
                { value: "TECHNICIAN", label: "Technician portal" },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

export default function OrgRolesList() {
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const isSystemAdmin = Boolean(user?.isSystemAdmin);
  const [tab, setTab] = useState("admin");

  return (
    <AppLayout>
      <PageShell
        title="Roles and Permissions"
        subtitle="Role groups for admins and technicians · per-person overrides · deletes = System Admin only"
        roleTag="Setup"
        backPath="/super-admin/home"
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16, borderRadius: 10 }}
          message="How to give someone access"
          description={
            <span>
              Permissions follow the org chart:{" "}
              <strong>Admin roles</strong> for office modules (Service, Sales,
              Procurement, Logistics, HR, Set-Up…).{" "}
              <strong>Technician roles</strong> use matching{" "}
              <em>(Field)</em> grants and stay <strong>self-scoped</strong>.
              General Set-Up is for Site Supervisor / Branch Head / Dept Head /
              Super Admin. Audit is Super Admin + Site Supervisor + Branch Head
              only. <strong>All deletions = System Admin only</strong>. After
              changing the chart seed, use “Reset to chart” on a system role.
            </span>
          }
        />

        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            {
              key: "admin",
              label: (
                <span>
                  <UserOutlined /> Admin roles
                </span>
              ),
              children: (
                <RolesTable
                  audience="ADMIN"
                  isSystemAdmin={isSystemAdmin}
                  navigate={navigate}
                />
              ),
            },
            {
              key: "technician",
              label: (
                <span>
                  <ToolOutlined /> Technician roles
                </span>
              ),
              children: (
                <RolesTable
                  audience="TECHNICIAN"
                  isSystemAdmin={isSystemAdmin}
                  navigate={navigate}
                />
              ),
            },
            {
              key: "assign",
              label: (
                <span>
                  <TeamOutlined /> Assign access
                </span>
              ),
              children: <AssignmentsPanel />,
            },
          ]}
        />
      </PageShell>
    </AppLayout>
  );
}
