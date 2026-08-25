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
  Flex,
  Typography,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
  TeamOutlined,
  UserOutlined,
  ToolOutlined,
  EditOutlined,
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

const { Text } = Typography;
const BRAND = "#be185d";

const AUDIENCE_META = {
  ADMIN: { color: "blue", label: "Office" },
  TECHNICIAN: { color: "purple", label: "Field" },
  BOTH: { color: "cyan", label: "Both" },
};

function HowItWorks() {
  const steps = [
    {
      n: "1",
      title: "Create a role",
      text: "Office roles for admins, field roles for technicians.",
    },
    {
      n: "2",
      title: "Tick what they can do",
      text: "View, add, edit, approve per module. Deletes stay System Admin only.",
    },
    {
      n: "3",
      title: "Assign to people",
      text: "Use Assign access to attach the role. Override only for exceptions.",
    },
  ];
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: 12,
        marginBottom: 20,
      }}
    >
      {steps.map((s) => (
        <Card
          key={s.n}
          size="small"
          style={{ borderRadius: 12, border: "1px solid #fce7f3" }}
        >
          <Flex gap={10} align="flex-start">
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "#fdf2f8",
                color: BRAND,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {s.n}
            </div>
            <div>
              <Text strong style={{ display: "block", fontSize: 13 }}>
                {s.title}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {s.text}
              </Text>
            </div>
          </Flex>
        </Card>
      ))}
    </div>
  );
}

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
      {
        title: "Role",
        key: "name",
        render: (_, row) => (
          <div>
            <Text strong style={{ display: "block" }}>
              {row.name}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {row.code}
              {row.isSystem ? " · Built-in" : " · Custom"}
            </Text>
          </div>
        ),
      },
      {
        title: "Who uses it",
        dataIndex: "audience",
        key: "audience",
        width: 110,
        render: (v) => {
          const m = AUDIENCE_META[v] || AUDIENCE_META.ADMIN;
          return <Tag color={m.color}>{m.label}</Tag>;
        },
      },
      {
        title: "Access",
        dataIndex: "grantedModuleCount",
        key: "grantedModuleCount",
        width: 130,
        render: (v) => {
          const n = v ?? 0;
          return (
            <Tag color={n ? "magenta" : "default"}>
              {n} module{n === 1 ? "" : "s"}
            </Tag>
          );
        },
      },
      {
        title: "Assigned to",
        key: "people",
        width: 140,
        render: (_, row) => {
          const admins = row.assignedUserCount ?? 0;
          const techs = row.assignedTechnicianCount ?? 0;
          if (!admins && !techs) {
            return <Text type="secondary">Nobody yet</Text>;
          }
          return (
            <Text>
              {admins ? `${admins} admin${admins === 1 ? "" : "s"}` : ""}
              {admins && techs ? " · " : ""}
              {techs ? `${techs} tech${techs === 1 ? "" : "s"}` : ""}
            </Text>
          );
        },
      },
      {
        title: "",
        key: "actions",
        fixed: "right",
        width: 150,
        onCell: () => ({ onClick: (e) => e.stopPropagation() }),
        render: (_, row) => (
          <Space size="small">
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => navigate(`/super-admin/roles/${row.id}`)}
            >
              Permissions
            </Button>
            {isSystemAdmin && !row.isSystem && (
              <Popconfirm
                title="Deactivate this role?"
                description="People keep their last saved access until you assign another role."
                onConfirm={() => handleDelete(row.id)}
              >
                <Tooltip title="Deactivate">
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label="Deactivate role"
                  />
                </Tooltip>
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
          placeholder="Search role name or code…"
          style={{ maxWidth: 320 }}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Button
          type="primary"
          icon={<PlusOutlined />}
          style={{ background: BRAND, borderColor: BRAND }}
          onClick={() => {
            form.resetFields();
            setCreateOpen(true);
          }}
        >
          New {audience === "TECHNICIAN" ? "field" : "office"} role
        </Button>
      </Flex>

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
        title={`New ${audience === "TECHNICIAN" ? "field" : "office"} role`}
        okText="Create and set permissions"
        okButtonProps={{
          loading: creating,
          style: { background: BRAND, borderColor: BRAND },
        }}
        onOk={handleCreate}
        onCancel={() => setCreateOpen(false)}
        destroyOnClose
      >
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          You’ll tick modules on the next screen. Keep the code short (e.g.
          SALES_TEAM).
        </Text>
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="Display name"
            rules={[{ required: true, message: "Enter a name people will recognise" }]}
          >
            <Input placeholder="e.g. Sales team" size="large" />
          </Form.Item>
          <Form.Item
            name="code"
            label="Code"
            extra="Used internally. Letters, numbers, underscore."
            rules={[
              { required: true, message: "Enter a code" },
              {
                pattern: /^[A-Za-z0-9_]{2,32}$/,
                message: "2–32 characters: A–Z, 0–9, _",
              },
            ]}
          >
            <Input
              placeholder="e.g. SALES_TEAM"
              size="large"
              style={{ textTransform: "uppercase" }}
            />
          </Form.Item>
          <Form.Item name="description" label="What this role is for">
            <Input.TextArea
              rows={2}
              placeholder="Optional — shown when assigning people"
              maxLength={500}
            />
          </Form.Item>
          <Form.Item label="Portal">
            <Select
              disabled
              value={audience}
              options={[
                { value: "ADMIN", label: "Office (admin app)" },
                { value: "TECHNICIAN", label: "Field (technician app)" },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

export default function OrgRolesList({ embedded = false }) {
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const isSystemAdmin = Boolean(user?.isSystemAdmin);
  const [tab, setTab] = useState("admin");

  const body = (
    <>
      <HowItWorks />

      <Tabs
        activeKey={tab}
        onChange={setTab}
        size="large"
        items={[
          {
            key: "admin",
            label: (
              <span>
                <UserOutlined /> Office roles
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
                <ToolOutlined /> Field roles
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
    </>
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Roles and Permissions"
        subtitle="Set what each job can open — then assign it to people"
        roleTag="Setup"
        backPath="/super-admin/home"
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
