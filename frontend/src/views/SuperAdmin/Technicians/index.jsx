import React, { useState, useMemo, useCallback } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Tag,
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
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import {
  useListTechniciansQuery,
  useDeleteTechnicianMutation,
} from "@redux/api/technicianApi";
import { useNotifier } from "@components/NotificationProvider";
import Helper from "@helpers/common.js";

const { Text } = Typography;

const THEME = {
  primary: "#701a40",
  danger: "#ff4d4f",
  borderRadius: 12,
  innerRadius: 8,
};

const TechnicianList = () => {
  const navigate = useNavigate();
  const notify = useNotifier();

  // State
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 600);
  const [pagination, setPagination] = useState({ page: 1, limit: 10 });

  // API Hooks - Mapping to the search/pagination DTOs
  const { data: response, isFetching } = useListTechniciansQuery({
    search: debouncedSearch || undefined,
    page: pagination.page,
    limit: pagination.limit,
  });

  const [deleteTechnician] = useDeleteTechnicianMutation();

  // Handlers
  const handleDelete = useCallback(
    async (id) => {
      try {
        await deleteTechnician(id).unwrap();
        notify("success", {
          message: "Technician Deleted",
          description: "The technician record has been removed successfully.",
        });
      } catch (error) {
        notify("error", {
          message: "Delete Failed",
          description: Helper.errorHandler(error),
        });
      }
    },
    [deleteTechnician, notify],
  );

  const handleSearchChange = (e) => {
    setSearch(e.target.value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // Column Definitions
  const columns = useMemo(
    () => [
      {
        title: "Tech ID",
        dataIndex: "techId",
        key: "techId",
        fixed: "left",
        width: 100,
        render: (id) => <Text strong>{id}</Text>,
      },
      {
        title: "Full Name",
        dataIndex: "fullName",
        key: "fullName",
        width: 180,
        render: (name) => <Text style={{ fontSize: "13px" }}>{name}</Text>,
      },
      {
        title: "Phone",
        dataIndex: "phone",
        key: "phone",
        width: 120,
        responsive: ["md"],
        render: (phone) => <Text style={{ fontSize: "13px" }}>{phone}</Text>,
      },
      {
        title: "Email",
        dataIndex: "email",
        key: "email",
        width: 200,
        responsive: ["lg"],
        render: (email) => (
          <Text style={{ fontSize: "13px" }} type="secondary">
            {email}
          </Text>
        ),
      },
      {
        title: "City",
        dataIndex: "city",
        key: "city",
        width: 150,
        render: (city) => <Text type="secondary">{city}</Text>,
      },
      {
        title: "Join Date",
        dataIndex: "joinDate",
        key: "joinDate",
        width: 120,
        responsive: ["lg"],
        render: (date) => (
          <Text style={{ fontSize: "13px" }}>
            {date ? dayjs(date).format("DD-MMM-YYYY") : "—"}
          </Text>
        ),
      },

      {
        title: "Status",
        dataIndex: "isActive",
        key: "status",
        width: 100,
        align: "center",
        render: (active) => (
          <Tag color={active ? "green" : "red"} style={{ borderRadius: 4 }}>
            {active ? "ACTIVE" : "INACTIVE"}
          </Tag>
        ),
      },
      {
        title: "Actions",
        key: "actions",
        fixed: "right",
        width: 100,
        align: "center",
        render: (_, row) => (
          <Flex gap={16} justify="center">
            <Tooltip title="Edit">
              <EditOutlined
                style={{
                  color: THEME.primary,
                  cursor: "pointer",
                  fontSize: 16,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/super-admin/technicians/edit/${row.id}`);
                }}
              />
            </Tooltip>

            <Popconfirm
              title="Delete Technician"
              description="Are you sure you want to delete this technician permanently?"
              onConfirm={() => handleDelete(row.id)}
              onCancel={(e) => e.stopPropagation()}
              okText="Yes, Delete"
              cancelText="No"
              okButtonProps={{ danger: true }}
            >
              <Tooltip title="Delete">
                <DeleteOutlined
                  style={{
                    color: THEME.danger,
                    cursor: "pointer",
                    fontSize: 16,
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              </Tooltip>
            </Popconfirm>
          </Flex>
        ),
      },
    ],
    [navigate, handleDelete],
  );

  return (
    <AppLayout>
      <PageShell
        title="Technicians"
        subtitle="Manage and directory of service staff"
        backPath="/super-admin/home"
      >
        <Card
          style={{ marginBottom: 16, borderRadius: THEME.borderRadius }}
          styles={{ body: { padding: "12px 24px" } }}
        >
          <Flex justify="space-between" align="center" gap={16} wrap="wrap">
            <Input
              placeholder="Search by name, email, phone, tech ID or city"
              prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
              style={{ maxWidth: 350, borderRadius: THEME.innerRadius }}
              onChange={handleSearchChange}
              value={search}
              allowClear
            />
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate("/super-admin/technicians/create")}
              style={{
                background: THEME.primary,
                borderRadius: THEME.innerRadius,
                height: 40,
                paddingInline: 24,
                border: "none",
              }}
            >
              Add New Technician
            </Button>
          </Flex>
        </Card>

        <Card
          style={{ borderRadius: THEME.borderRadius, overflow: "hidden" }}
          styles={{ body: { padding: 0 } }}
        >
          <DataTable
            // Based on your JSON: response.data.data contains the array
            dataSource={response?.data?.data || []}
            columns={columns}
            // Based on your JSON: response.data.meta contains total, page, etc.
            meta={response?.data?.meta}
            loading={isFetching}
            rowKey="id"
            scroll={{ x: 1000 }}
            onChange={(p, l) => setPagination({ page: p, limit: l })}
            onRow={(record) => ({
              onClick: (e) => {
                // If a child (like Popconfirm or Edit icon) was clicked, don't trigger row click
                if (e.defaultPrevented) return;
                navigate(`/super-admin/technicians/${record.id}`);
              },
              style: { cursor: "pointer" },
            })}
          />
        </Card>
      </PageShell>
    </AppLayout>
  );
};

export default TechnicianList;
