import React, { useMemo, useState } from "react";

import {

  Input,

  Button,

  Card,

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

  useListDepartmentsQuery,

  useCreateDepartmentMutation,

  useUpdateDepartmentMutation,

  useDeleteDepartmentMutation,

} from "@redux/api/departmentApi";

import useModulePermission, { MODULE } from "@hooks/useModulePermission";



const BRAND = "#4338ca";



export default function DepartmentsAdmin({ embedded = false }) {

  const notify = useNotifier();

  const { can, isSystemAdmin } = useModulePermission();

  const canCreate = can(MODULE.DEPARTMENTS, "create");



  const [search, setSearch] = useState("");

  const [debouncedSearch] = useDebounce(search, 400);

  const [page, setPage] = useState(1);

  const [limit, setLimit] = useState(10);

  const [editTarget, setEditTarget] = useState(null);

  const [form] = Form.useForm();



  const { data: response, isFetching } = useListDepartmentsQuery({

    search: debouncedSearch || undefined,

    page,

    limit,

  });



  const [createDepartment, { isLoading: creating }] =

    useCreateDepartmentMutation();

  const [updateDepartment, { isLoading: updating }] =

    useUpdateDepartmentMutation();

  const [deleteDepartment] = useDeleteDepartmentMutation();



  const rows = response?.data?.data ?? [];

  const meta = response?.data?.meta;

  const hasFilters = Boolean(search);



  const handleReset = () => {

    setSearch("");

    setPage(1);

  };



  const openCreate = () => {

    form.resetFields();

    form.setFieldsValue({ isActive: true });

    setEditTarget({});

  };



  const openEdit = (row) => {

    form.setFieldsValue({

      name: row.name,

      code: row.code,

      isActive: row.isActive !== false,

    });

    setEditTarget(row);

  };



  const handleSubmit = async () => {

    try {

      const values = await form.validateFields();

      const payload = {

        name: values.name?.trim(),

        code: values.code?.trim().toUpperCase(),

        ...(editTarget?.id

          ? { isActive: values.isActive !== false }

          : {}),

      };

      if (editTarget?.id) {

        await updateDepartment({ id: editTarget.id, ...payload }).unwrap();

        notify("success", { message: "Department updated" });

      } else {

        await createDepartment(payload).unwrap();

        notify("success", { message: "Department created" });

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



  const handleDelete = async (id) => {

    try {

      await deleteDepartment(id).unwrap();

      notify("success", { message: "Department deactivated" });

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

        render: (v) => <Tag color="blue">{v}</Tag>,

      },

      {

        title: "Status",

        dataIndex: "isActive",

        key: "isActive",

        width: 100,

        render: (v) =>

          v === false ? <Tag>Inactive</Tag> : <Tag color="green">Active</Tag>,

      },

      {

        title: "Actions",

        key: "actions",

        fixed: "right",

        width: 120,

        onCell: () => ({ onClick: (e) => e.stopPropagation() }),

        render: (_, row) => (

          <Space size="small">

            <Tooltip title="Edit">

              <Button

                type="text"

                size="small"

                icon={<EditOutlined />}

                aria-label="Edit department"

                onClick={() => openEdit(row)}

              />

            </Tooltip>

            {isSystemAdmin && row.isActive !== false && (

              <Popconfirm

                title="Deactivate this department?"

                onConfirm={() => handleDelete(row.id)}

              >

                <Tooltip title="Deactivate">

                  <Button

                    type="text"

                    size="small"

                    danger

                    icon={<DeleteOutlined />}

                    aria-label="Deactivate department"

                  />

                </Tooltip>

              </Popconfirm>

            )}

          </Space>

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

        title="Department"

        subtitle="Org teams that drive default role assignment (Sales → Sales role, etc.)"

        roleTag="Setup"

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

                New Department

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

        title={editTarget?.id ? "Edit Department" : "New Department"}

        okText={editTarget?.id ? "Save" : "Create"}

        okButtonProps={{

          loading: creating || updating,

          style: { background: BRAND, borderColor: BRAND },

        }}

        onOk={handleSubmit}

        onCancel={() => setEditTarget(null)}

        destroyOnClose

      >

        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>

          <Form.Item

            name="name"

            label="Name"

            rules={[{ required: true, message: "Enter department name" }]}

          >

            <Input placeholder="e.g. Procurement" />

          </Form.Item>

          <Form.Item

            name="code"

            label="Code"

            extra="Uppercase letters, numbers, underscore"

            rules={[

              { required: true, message: "Enter a code" },

              {

                pattern: /^[A-Za-z0-9_]{2,32}$/,

                message: "2–32 chars: A-Z, 0-9, _",

              },

            ]}

          >

            <Input

              placeholder="e.g. PROCUREMENT"

              style={{ textTransform: "uppercase" }}

            />

          </Form.Item>

          {editTarget?.id && (

            <Form.Item name="isActive" label="Active" valuePropName="checked">

              <Switch />

            </Form.Item>

          )}

        </Form>

      </Modal>

        </>
  );

  if (embedded) return body;

  return <AppLayout>{body}</AppLayout>;

}


