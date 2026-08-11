import React, { useMemo, useState, useCallback } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Tag,
  Popconfirm,
  Tooltip,
  Alert,
  Select,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";

import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import TechniciansExportButton from "../../ExportButton";
import {
  useListTechniciansQuery,
  useDeleteTechnicianMutation,
} from "@redux/api/technicianApi";
import { useListOrgRolesQuery } from "@redux/api/orgRoleApi";
import { useNotifier } from "@components/NotificationProvider";
import Helper from "@helpers/common.js";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Text } = Typography;

const THEME = {
  primary: "#701a40",
  danger: "#ff4d4f",
  innerRadius: 8,
};

export default function CurrentEmployeesTab() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const { branchQueryParam, membershipError } = useBranch();
  const { can, isSystemAdmin } = useModulePermission();
  const canCreate = can(MODULE.TECHNICIANS, "create");
  const canEdit = can(MODULE.TECHNICIANS, "edit");

  const [search, setSearch] = useState("");
  const [orgRoleId, setOrgRoleId] = useState(undefined);
  const [statusFilter, setStatusFilter] = useState("active");
  const [debouncedSearch] = useDebounce(search, 600);
  const [pagination, setPagination] = useState({ page: 1, limit: 10 });

  const { data: rolesRes } = useListOrgRolesQuery({
    page: 1,
    limit: 100,
    isActive: true,
    audience: "TECHNICIAN",
  });
  const roleFilterOptions = useMemo(
    () =>
      (rolesRes?.data?.data ?? []).map((r) => ({
        value: r.id,
        label: r.code ? `${r.name} (${r.code})` : r.name,
      })),
    [rolesRes],
  );

  const isActiveParam =
    statusFilter === "active"
      ? true
      : statusFilter === "inactive" || statusFilter === "retired"
        ? false
        : undefined;
  const hasExitDateParam =
    statusFilter === "retired"
      ? true
      : statusFilter === "inactive"
        ? false
        : undefined;

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      page: pagination.page,
      limit: pagination.limit,
      branchId: branchQueryParam,
      orgRoleId: orgRoleId || undefined,
      isActive: isActiveParam,
      hasExitDate: hasExitDateParam,
    }),
    [
      debouncedSearch,
      pagination.page,
      pagination.limit,
      branchQueryParam,
      orgRoleId,
      isActiveParam,
      hasExitDateParam,
    ],
  );

  const { data: response, isFetching } = useListTechniciansQuery(queryParams, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const [deleteTechnician] = useDeleteTechnicianMutation();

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
        width: 160,
        render: (name) => <Text style={{ fontSize: "13px" }}>{name}</Text>,
      },
      {
        title: "Role",
        key: "orgRole",
        width: 160,
        render: (_, row) =>
          row.orgRole ? (
            <Tag color="purple" style={{ borderRadius: 4, margin: 0 }}>
              {row.orgRole.name}
            </Tag>
          ) : (
            <Text type="secondary" style={{ fontSize: 12 }}>
              No role
            </Text>
          ),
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
        width: 180,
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
        width: 110,
        render: (city) => <Text type="secondary">{city}</Text>,
      },
      {
        title: "Branches",
        dataIndex: "branches",
        key: "branches",
        width: 180,
        render: (branches) => {
          if (!branches?.length) {
            return (
              <Text type="secondary" style={{ fontSize: 12 }}>
                —
              </Text>
            );
          }
          return (
            <Flex gap={4} wrap="wrap">
              {branches.map((b) => (
                <Tag
                  key={b.id}
                  color={b.isPrimary ? "purple" : "default"}
                  style={{ marginInlineEnd: 0, borderRadius: 4 }}
                >
                  {b.code || b.name}
                  {b.isPrimary ? " ★" : ""}
                </Tag>
              ))}
            </Flex>
          );
        },
      },
      {
        title: "Access",
        key: "access",
        width: 120,
        responsive: ["xl"],
        render: (_, row) => {
          if (
            row.quotationCanCreate ||
            row.quotationCanEdit ||
            row.quotationCanExport
          ) {
            return (
              <Tag color="geekblue" style={{ borderRadius: 4 }}>
                Quotes
              </Tag>
            );
          }
          return (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Field
            </Text>
          );
        },
      },
      {
        title: "Status",
        dataIndex: "isActive",
        key: "status",
        width: 110,
        align: "center",
        render: (active, row) => {
          if (active) {
            return (
              <Tag color="green" style={{ borderRadius: 4 }}>
                ACTIVE
              </Tag>
            );
          }
          if (row.exitDate) {
            return (
              <Tag color="default" style={{ borderRadius: 4 }}>
                RETIRED
              </Tag>
            );
          }
          return (
            <Tag color="red" style={{ borderRadius: 4 }}>
              INACTIVE
            </Tag>
          );
        },
      },
      {
        title: "Actions",
        key: "actions",
        fixed: "right",
        width: 100,
        align: "center",
        render: (_, row) => (
          <Flex gap={16} justify="center">
            {canEdit && (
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
            )}

            {isSystemAdmin && (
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
            )}
          </Flex>
        ),
      },
    ],
    [navigate, handleDelete, canEdit, isSystemAdmin],
  );

  return (
    <>
      <PageActionBar style={{ marginBottom: 16 }}>
        <TechniciansExportButton
          filters={{
            search: debouncedSearch || undefined,
            branchId: branchQueryParam,
            orgRoleId: orgRoleId || undefined,
            isActive: isActiveParam,
            hasExitDate: hasExitDateParam,
          }}
        />
        {canCreate && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate("/super-admin/technicians/create")}
            style={{
              background: THEME.primary,
              borderRadius: THEME.innerRadius,
              height: 34,
              paddingInline: 20,
              border: "none",
            }}
          >
            Add New
          </Button>
        )}
      </PageActionBar>

      {membershipError ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="No branch access"
          description="You are not assigned to any branch. Contact a system administrator."
        />
      ) : null}

      <FilterBar>
        <Input
          placeholder="Search name, email, phone, tech ID, city, role"
          prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
          style={{ width: 320, borderRadius: THEME.innerRadius }}
          onChange={(e) => {
            setSearch(e.target.value);
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
          value={search}
          allowClear
        />
        <Select
          allowClear
          placeholder="Filter by role"
          style={{ width: 220 }}
          options={roleFilterOptions}
          value={orgRoleId}
          onChange={(v) => {
            setOrgRoleId(v);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
        />
        <Select
          value={statusFilter}
          style={{ width: 160 }}
          onChange={(v) => {
            setStatusFilter(v);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
          options={[
            { value: "active", label: "Current (active)" },
            { value: "inactive", label: "Inactive" },
            { value: "retired", label: "Retired" },
            { value: "all", label: "All employees" },
          ]}
        />
      </FilterBar>

      <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
        <DataTable
          dataSource={response?.data?.data || []}
          columns={columns}
          meta={response?.data?.meta}
          loading={isFetching || branchQueryParam === undefined}
          rowKey="id"
          scroll={{ x: 1200 }}
          onChange={(p, l) => setPagination({ page: p, limit: l })}
          onRow={(record) => ({
            onClick: (e) => {
              if (e.defaultPrevented) return;
              navigate(`/super-admin/technicians/${record.id}`);
            },
            style: { cursor: "pointer" },
          })}
        />
      </Card>
    </>
  );
}
