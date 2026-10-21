import React, { useMemo, useState } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Tag,
  Modal,
  Form,
  Switch,
  Popconfirm,
  Tooltip,
  Space,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EditOutlined,
  StarOutlined,
  StarFilled,
  DeleteOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useListBranchesQuery,
  useCreateBranchMutation,
  useUpdateBranchMutation,
  useSetDefaultBranchMutation,
  useDeactivateBranchMutation,
} from "@redux/api/branchesApi";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Text } = Typography;
const BRAND = "#1a3a70";

export default function BranchesAdmin({ embedded = false }) {
  const notify = useNotifier();
  const { can, isSystemAdmin } = useModulePermission();
  const canCreate = can(MODULE.BRANCHES, "create");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const { data: response, isFetching } = useListBranchesQuery({
    search: debouncedSearch || undefined,
    page,
    limit,
  });

  const [createBranch, { isLoading: creating }] = useCreateBranchMutation();
  const [updateBranch, { isLoading: updating }] = useUpdateBranchMutation();
  const [setDefaultBranch] = useSetDefaultBranchMutation();
  const [deactivateBranch] = useDeactivateBranchMutation();

  const [editTarget, setEditTarget] = useState(null); // null=closed, {}=create, {...branch}=edit
  const [form] = Form.useForm();

  const rows = response?.data?.data ?? response?.data ?? [];
  const meta = response?.data?.meta;
  const hasFilters = Boolean(search);

  const handleReset = () => {
    setSearch("");
    setPage(1);
  };

  const openCreate = () => {
    form.resetFields();
    setEditTarget({});
  };

  const openEdit = (branch) => {
    form.setFieldsValue({
      name: branch.name,
      code: branch.code,
      city: branch.city,
      state: branch.state,
      pincode: branch.pincode,
      gstin: branch.gstin,
      address: branch.address,
      phone: branch.phone,
      isActive: branch.isActive !== false,
    });
    setEditTarget(branch);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        name: values.name?.trim(),
        code: values.code?.trim().toUpperCase(),
        city: values.city?.trim() || undefined,
        state: values.state?.trim() || null,
        pincode: values.pincode?.trim() || null,
        gstin: values.gstin?.trim().toUpperCase() || null,
        address: values.address?.trim() || undefined,
        phone: values.phone?.trim() || undefined,
        isActive: values.isActive !== false,
      };
      if (editTarget?.id) {
        await updateBranch({ id: editTarget.id, ...payload }).unwrap();
        notify("success", { message: "Branch updated" });
      } else {
        await createBranch(payload).unwrap();
        notify("success", { message: "Branch created" });
      }
      setEditTarget(null);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await setDefaultBranch(id).unwrap();
      notify("success", { message: "Default branch updated" });
    } catch (err) {
      notify("error", {
        message: "Failed to set default",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDeactivate = async (id) => {
    try {
      await deactivateBranch(id).unwrap();
      notify("success", { message: "Branch deactivated" });
    } catch (err) {
      notify("error", {
        message: "Failed to deactivate",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const columns = useMemo(
    () => [
      {
        title: "Name",
        dataIndex: "name",
        key: "name",
        render: (v, row) => (
          <Flex align="center" gap={8}>
            <Text strong>{v}</Text>
            {row.isDefault && <Tag color="gold">Default</Tag>}
          </Flex>
        ),
      },
      { title: "Code", dataIndex: "code", key: "code", width: 100 },
      { title: "City", dataIndex: "city", key: "city", width: 140 },
      {
        title: "Phone",
        dataIndex: "phone",
        key: "phone",
        width: 140,
        render: (v) => v || "—",
      },
      {
        title: "Status",
        dataIndex: "isActive",
        key: "isActive",
        width: 100,
        render: (v) => (v === false ? <Tag>Inactive</Tag> : <Tag color="green">Active</Tag>),
      },
      {
        title: "Actions",
        key: "actions",
        fixed: "right",
        width: 140,
        onCell: () => ({ onClick: (e) => e.stopPropagation() }),
        render: (_, row) =>
          isSystemAdmin ? (
          <Space size="small">
            <Tooltip title={row.isDefault ? "Default branch" : "Set as default"}>
              <Button
                type="text"
                size="small"
                icon={row.isDefault ? <StarFilled style={{ color: "#f59e0b" }} /> : <StarOutlined />}
                disabled={row.isDefault}
                aria-label={row.isDefault ? "Default branch" : "Set as default branch"}
                onClick={() => handleSetDefault(row.id)}
              />
            </Tooltip>
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label="Edit branch"
                onClick={() => openEdit(row)}
              />
            </Tooltip>
            {row.isActive !== false && (
              <Popconfirm
                title="Deactivate this branch?"
                onConfirm={() => handleDeactivate(row.id)}
              >
                <Tooltip title="Deactivate">
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label="Deactivate branch"
                  />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
          ) : (
            <Text type="secondary">View only</Text>
          ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSystemAdmin],
  );

  const body = (
    <>

      <PageShell
        embedded={embedded}
        title="Branches"
        subtitle="Manage service branches and locations"
        roleTag="Branches"
        backPath="/super-admin/home"
        extra={
          <PageActionBar>
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={openCreate}
              >
                New Branch
              </Button>
            )}
          </PageActionBar>
        }
      >
        <FilterBar
          extra={
            hasFilters ? (
              <Button
                type="link"
                icon={<ClearOutlined />}
                onClick={handleReset}
              >
                Reset
              </Button>
            ) : null
          }
        >
          <Input
            placeholder="Search name, code, or city…"
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 300 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </FilterBar>

        <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
          <DataTable
            dataSource={rows}
            columns={columns}
            meta={meta}
            loading={isFetching}
            onChange={(p, l) => {
              setPage(p);
              setLimit(l);
            }}
          />
        </Card>
      </PageShell>

      <Modal
        open={Boolean(editTarget)}
        title={editTarget?.id ? "Edit Branch" : "New Branch"}
        okText={editTarget?.id ? "Save Changes" : "Create Branch"}
        okButtonProps={{ loading: creating || updating, style: { background: BRAND, borderColor: BRAND } }}
        onOk={handleSubmit}
        onCancel={() => setEditTarget(null)}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="Branch Name"
            rules={[{ required: true, message: "Enter branch name" }]}
          >
            <Input placeholder="e.g. Mumbai HQ" />
          </Form.Item>
          <Form.Item
            name="code"
            label="Branch Code"
            extra="2-12 uppercase letters/numbers, e.g. MUM01"
            rules={[
              { required: true, message: "Enter a branch code" },
              {
                pattern: /^[A-Za-z0-9]{2,12}$/,
                message: "Use 2-12 letters/numbers only",
              },
            ]}
          >
            <Input placeholder="e.g. MUM01" style={{ textTransform: "uppercase" }} />
          </Form.Item>
          <Form.Item name="city" label="City">
            <Input />
          </Form.Item>
          <Form.Item name="state" label="State">
            <Input />
          </Form.Item>
          <Form.Item name="pincode" label="Pincode">
            <Input maxLength={12} inputMode="numeric" />
          </Form.Item>
          <Form.Item
            name="gstin"
            label="Branch GSTIN"
            extra="Used to determine the correct GST type for quotations from this branch."
            rules={[{ pattern: /^\d{2}[A-Za-z]{5}\d{4}[A-Za-z][A-Za-z0-9]Z[A-Za-z0-9]$/, message: "Enter a valid 15-character GSTIN" }]}
          >
            <Input maxLength={15} style={{ textTransform: "uppercase" }} placeholder="e.g. 27AAHCR6518E1ZB" />
          </Form.Item>
          <Form.Item name="address" label="Address">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="phone" label="Phone">
            <Input />
          </Form.Item>
          <Form.Item name="isActive" label="Active" valuePropName="checked">
            <Switch defaultChecked />
          </Form.Item>
        </Form>
      </Modal>
        </>
  );

  if (embedded) return body;

  return <AppLayout>{body}</AppLayout>;
}
