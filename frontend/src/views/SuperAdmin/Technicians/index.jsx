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

// Configuration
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
  const [debouncedSearch] = useDebounce(search, 600); // 600ms is usually the sweet spot for UX
  const [pagination, setPagination] = useState({ page: 1, limit: 10 });

  // API Hooks
  const { data: response, isFetching } = useListTechniciansQuery({
    search: debouncedSearch,
    page: pagination.page,
    limit: pagination.limit,
  });

  const [deleteTechnician, { isLoading: isDeleting }] =
    useDeleteTechnicianMutation();

  // Handlers
  const handleDelete = useCallback(
    async (id) => {
      try {
        await deleteTechnician(id).unwrap();
        notify.success("success", {
          message: "Technician deleted successfully",
          description: "The technician has been removed from the system.",
        });
      } catch (error) {
        notify.error("error", {
          message: "Failed to delete technician",
          description: Helper.getErrorMessage(error),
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
        width: 90,
        render: (id) => <Text>{id}</Text>,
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
        width: 100,
        // Responsive: Only show on screens medium and larger
        responsive: ["md"],
        render: (phone) => (
          <Text style={{ fontSize: "13px" }} copyable>
            {phone}
          </Text>
        ),
      },
      {
        title: "Email",
        dataIndex: "email",
        key: "email",
        width: 200,
        responsive: ["lg"],
        render: (email) => (
          <Text style={{ fontSize: "13px" }} copyable>
            {email}
          </Text>
        ),
      },
      {
        title: "City",
        dataIndex: "city",
        key: "city",
        width: 120,
        render: (city) => <Text type="secondary">{city}</Text>,
      },
      {
        title: "PAN Number",
        dataIndex: "panNumber",
        key: "panNumber",
        width: 90,
        responsive: ["xl"],
        render: (pan) =>
          pan ? (
            <Text style={{ fontSize: "13px" }} copyable>
              {pan}
            </Text>
          ) : (
            <Text type="disabled">—</Text>
          ),
      },
      {
        title: "Join Date",
        dataIndex: "joinDate",
        key: "joinDate",
        width: 80,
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
        width: 60,
        align: "center",
        render: (active) => (
          <Tag color={active ? "success" : "error"}>
            {active ? "ACTIVE" : "INACTIVE"}
          </Tag>
        ),
      },
      {
        title: "Actions",
        key: "actions",
        fixed: "right",
        width: 90,
        align: "center",
        render: (_, row) => (
          <Flex gap={14} justify="center">
            <EditOutlined
              style={{ color: THEME.primary, cursor: "pointer" }}
              onClick={(e) => {
                e.stopPropagation(); // Stops row navigation
                navigate(`/super-admin/technicians/edit/${row.id}`);
              }}
            />

            <Popconfirm
              title="Are you sure you want to delete permanently this technician?"
              onConfirm={() => handleDelete(row.id)}
              onCancel={(e) => e.stopPropagation()}
            >
              <DeleteOutlined
                style={{ color: "#ff4d4f", cursor: "pointer" }}
                onClick={(e) => e.stopPropagation()}
              />
            </Popconfirm>
          </Flex>
        ),
      },
    ],
    [navigate, THEME.primary],
  );
  return (
    <AppLayout>
      <PageShell
        title="Technicians"
        subtitle="Manage and directory of service staff"
        backPath="/super-admin/home"
      >
        {/* Search and Filter Header */}
        <Card
          style={{ marginBottom: 16, borderRadius: THEME.borderRadius }}
          styles={{ body: { padding: "12px 24px" } }}
        >
          <Flex justify="space-between" align="center" gap={16} wrap="wrap">
            <Input
              placeholder="Search by name, ID or phone..."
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
              }}
            >
              Add New Technician
            </Button>
          </Flex>
        </Card>

        {/* Data Table */}
        <Card
          style={{ borderRadius: THEME.borderRadius, overflow: "hidden" }}
          styles={{ body: { padding: 0 } }}
        >
          <DataTable
            dataSource={response?.data?.data || []}
            columns={columns}
            meta={response?.data?.meta}
            loading={isFetching}
            rowKey="id"
            scroll={{ x: 1000 }}
            onChange={(p, l) => setPagination({ page: p, limit: l })}
            onRow={(record) => ({
              onClick: (e) => {
                // If the click is on an action (button/popconfirm), don't navigate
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
