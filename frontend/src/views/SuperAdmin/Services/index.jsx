import React, { useState, useMemo, useCallback } from "react";
import {
  Input,
  Button,
  Card,
  Tag,
  Switch,
  Typography,
  Space,
  Popconfirm,
  Tooltip,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useListServicesQuery,
  useDeleteServiceMutation,
  useUpdateServiceMutation,
} from "@redux/api/serviceApi";

const { Text } = Typography;

export default function ServicesList() {
  const navigate = useNavigate();
  const notify = useNotifier();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 800);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const { data: response, isFetching } = useListServicesQuery({
    search: debouncedSearch,
    page,
    limit,
  });

  const [deleteService, { isLoading: isDeleting }] = useDeleteServiceMutation();
  const [updateService] = useUpdateServiceMutation();

  const handleTableChange = (newPage, newLimit) => {
    setPage(newPage);
    setLimit(newLimit);
  };

  const handleStatusToggle = useCallback(
    async (id, currentStatus) => {
      try {
        await updateService({ id, isActive: !currentStatus }).unwrap();
        notify("success", { message: "Service status updated" });
      } catch (error) {
        notify("error", {
          message: "Update failed",
          description: Helpers.errorHandler(error),
        });
      }
    },
    [updateService, notify],
  );

  const handleDelete = useCallback(
    async (id) => {
      try {
        await deleteService(id).unwrap();
        notify("success", {
          message: "Service deleted",
          description: "Service removed from catalog",
        });
      } catch (error) {
        notify("error", {
          message: "Delete failed",
          description: Helpers.errorHandler(error),
        });
      }
    },
    [deleteService, notify],
  );

  const columns = useMemo(
    () => [
      {
        title: "Order",
        dataIndex: "sortOrder",
        key: "sortOrder",
        width: 100,
        render: (order) => <Tag color="geekblue">{order ?? 0}</Tag>,
      },
      {
        title: "Service Name",
        dataIndex: "name",
        key: "name",
        render: (name, record) => (
          <Space>
            <Text strong style={{ fontSize: 15 }}>
              {name}
            </Text>
            {record.isSystem && (
              <Tag color="purple" bordered={false}>
                SYSTEM
              </Tag>
            )}
          </Space>
        ),
      },
      {
        title: "Status",
        dataIndex: "isActive",
        key: "status",
        align: "center",
        width: 120,
        render: (isActive, record) => (
          <Switch
            size="small"
            checked={isActive}
            onChange={() => handleStatusToggle(record.id, isActive)}
            checkedChildren="ON"
            unCheckedChildren="OFF"
          />
        ),
      },
      {
        title: "Actions",
        key: "actions",
        align: "right",
        width: 150,
        render: (_, row) => (
          <Space>
            <Tooltip title="Edit Properties">
              <Button
                type="text"
                icon={<EditOutlined style={{ color: "var(--primary)" }} />}
                onClick={() =>
                  navigate(`/super-admin/product-categories/edit/${row.id}`)
                }
              />
            </Tooltip>

            {!row.isSystem ? (
              <Popconfirm
                title="Delete Service?"
                description="This action cannot be undone."
                onConfirm={() => handleDelete(row.id)}
                okButtonProps={{ danger: true, loading: isDeleting }}
                okText="Delete"
              >
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            ) : (
              <Tooltip title="System services cannot be deleted">
                <Button type="text" disabled icon={<DeleteOutlined />} />
              </Tooltip>
            )}
          </Space>
        ),
      },
    ],
    [navigate, isDeleting, handleStatusToggle, handleDelete],
  );

  return (
    <AppLayout>
      <PageShell
        title="Service Catalog"
        subtitle="Manage available services and display preferences"
        backPath="/super-admin/home"
      >
        <Card bordered={false} style={{ marginBottom: 20, borderRadius: 12 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <Input
              placeholder="Filter by name..."
              prefix={<SearchOutlined />}
              style={{ maxWidth: 350, height: 40 }}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              allowClear
            />
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined />}
              onClick={() => navigate("/super-admin/product-categories/create")}
              style={{ borderRadius: 8 }}
            >
              Add Service
            </Button>
          </div>
        </Card>

        <DataTable
          dataSource={response?.data?.data}
          columns={columns}
          meta={response?.data?.meta}
          loading={isFetching}
          onChange={handleTableChange}
          rowKey="id"
        />
      </PageShell>
    </AppLayout>
  );
}
