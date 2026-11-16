// src/views/SuperAdmin/Vendors/index.jsx
import React, { useCallback, useMemo, useState } from "react";
import {
  Avatar,
  Button,
  Card,
  Descriptions,
  Drawer,
  Dropdown,
  Flex,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  PlusOutlined,
  SearchOutlined,
  ContainerOutlined,
  ClearOutlined,
  ShoppingCartOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  EditOutlined,
  DeleteOutlined,
  MoreOutlined,
  StopOutlined,
  CheckCircleOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useNavigate, useLocation } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import BulkImportModal from "@components/BulkImportModal";
import {
  useListVendorsQuery,
  useUpdateVendorMutation,
  useDeleteVendorMutation,
} from "@redux/api/purchaseOrderApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { vendorBasePath, purchaseOrderBasePath, portalHomePath } from "@helpers/portalPaths";

const { Text } = Typography;
const BRAND = "#0f766e";

function vendorInitials(name) {
  if (!name?.trim()) return "V";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function VendorsList({ embedded = false }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = vendorBasePath(pathname);
  const poBase = purchaseOrderBasePath(pathname);
  const homePath = portalHomePath(pathname);
  const notify = useNotifier();
  const { can, isSystemAdmin } = useModulePermission();
  const canCreate = can(MODULE.VENDORS, "create");
  const [bulkOpen, setBulkOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [statusFilter, setStatusFilter] = useState("active");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [viewVendor, setViewVendor] = useState(null);

  const params = useMemo(() => {
    const isActive =
      statusFilter === "active"
        ? true
        : statusFilter === "inactive"
          ? false
          : undefined;
    return {
      page,
      limit,
      search: debouncedSearch || undefined,
      ...(isActive !== undefined ? { isActive } : {}),
    };
  }, [page, limit, debouncedSearch, statusFilter]);

  const { data: response, isFetching, refetch } = useListVendorsQuery(params);
  const [updateVendor, { isLoading: isUpdating }] = useUpdateVendorMutation();
  const [deleteVendor, { isLoading: isDeleting }] = useDeleteVendorMutation();

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;
  const hasFilters = Boolean(search) || statusFilter !== "active";

  const handleToggleActive = useCallback(
    async (row) => {
      const next = row.isActive === false;
      try {
        await updateVendor({ id: row.id, isActive: next }).unwrap();
        notify("success", {
          message: next ? "Vendor activated" : "Vendor deactivated",
          description: row.name,
        });
      } catch (err) {
        notify("error", {
          message: "Update failed",
          description: Helpers.errorHandler(err),
        });
      }
    },
    [updateVendor, notify],
  );

  const handleDelete = useCallback(
    async (id) => {
      try {
        await deleteVendor(id).unwrap();
        notify("success", {
          message: "Vendor deleted",
          description: "The vendor has been removed from the list.",
        });
        if (viewVendor?.id === id) setViewVendor(null);
      } catch (err) {
        notify("error", {
          message: "Delete failed",
          description: Helpers.errorHandler(err),
        });
      }
    },
    [deleteVendor, notify, viewVendor],
  );

  const columns = useMemo(
    () => [
      {
        title: "Code",
        dataIndex: "code",
        key: "code",
        width: 120,
        fixed: "left",
        render: (code) =>
          code ? (
            <Text
              code
              copyable={{ tooltips: false }}
              style={{ fontSize: 12, color: BRAND, whiteSpace: "nowrap" }}
            >
              {code}
            </Text>
          ) : (
            <Text type="secondary">—</Text>
          ),
      },
      {
        title: "Vendor",
        key: "name",
        width: 260,
        render: (_, row) => (
          <Flex align="center" gap={12}>
            <Avatar
              size={36}
              style={{
                background: row.isActive === false ? "#f1f5f9" : "#ccfbf1",
                color: row.isActive === false ? "#64748b" : BRAND,
                fontWeight: 700,
                fontSize: 13,
                flexShrink: 0,
              }}
            >
              {vendorInitials(row.name)}
            </Avatar>
            <Flex vertical gap={0} style={{ minWidth: 0 }}>
              <Text
                strong
                ellipsis={{ tooltip: row.name }}
                style={{ fontSize: 13, lineHeight: 1.3 }}
              >
                {row.name}
              </Text>
              {row.gstNumber ? (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  GST {row.gstNumber}
                </Text>
              ) : null}
            </Flex>
          </Flex>
        ),
      },
      {
        title: "Contact",
        key: "contact",
        width: 160,
        responsive: ["md"],
        render: (_, row) => (
          <Text style={{ fontSize: 13 }}>{row.contactName || "—"}</Text>
        ),
      },
      {
        title: "Phone",
        dataIndex: "phone",
        key: "phone",
        width: 140,
        responsive: ["md"],
        render: (phone) =>
          phone ? (
            <Flex align="center" gap={6}>
              <PhoneOutlined style={{ color: "#94a3b8", fontSize: 12 }} />
              <Text style={{ fontSize: 13 }} copyable={{ tooltips: false }}>
                {phone}
              </Text>
            </Flex>
          ) : (
            <Text type="secondary">—</Text>
          ),
      },
      {
        title: "Email",
        dataIndex: "email",
        key: "email",
        width: 200,
        responsive: ["lg"],
        ellipsis: true,
        render: (email) =>
          email ? (
            <Flex align="center" gap={6} style={{ minWidth: 0 }}>
              <MailOutlined style={{ color: "#94a3b8", fontSize: 12 }} />
              <Text
                ellipsis={{ tooltip: email }}
                style={{ fontSize: 13, maxWidth: 160 }}
              >
                {email}
              </Text>
            </Flex>
          ) : (
            <Text type="secondary">—</Text>
          ),
      },
      {
        title: "Location",
        key: "location",
        width: 180,
        responsive: ["lg"],
        render: (_, row) => {
          const loc = [row.city, row.state].filter(Boolean).join(", ");
          if (!loc) return <Text type="secondary">—</Text>;
          return (
            <Flex align="center" gap={6}>
              <EnvironmentOutlined style={{ color: "#94a3b8", fontSize: 12 }} />
              <Text ellipsis={{ tooltip: loc }} style={{ fontSize: 13 }}>
                {loc}
              </Text>
            </Flex>
          );
        },
      },
      {
        title: "Status",
        dataIndex: "isActive",
        key: "isActive",
        width: 100,
        align: "center",
        render: (active) =>
          active === false ? (
            <Tag style={{ borderRadius: 4, margin: 0 }}>Inactive</Tag>
          ) : (
            <Tag color="green" style={{ borderRadius: 4, margin: 0 }}>
              Active
            </Tag>
          ),
      },
      {
        title: "Actions",
        key: "actions",
        width: 120,
        fixed: "right",
        align: "center",
        render: (_, row) => {
          const moreItems = [
            {
              key: "edit",
              icon: <EditOutlined />,
              label: "Edit vendor",
              onClick: () => navigate(`${base}/edit/${row.id}`),
            },
            {
              key: "po",
              icon: <ShoppingCartOutlined />,
              label: "Create purchase order",
              disabled: row.isActive === false,
              onClick: () =>
                navigate(
                  `${poBase}/new?vendorId=${encodeURIComponent(row.id)}`,
                ),
            },
            {
              key: "toggle",
              icon:
                row.isActive === false ? (
                  <CheckCircleOutlined />
                ) : (
                  <StopOutlined />
                ),
              label: row.isActive === false ? "Activate" : "Deactivate",
              onClick: () => handleToggleActive(row),
            },
          ];

          return (
            <Space size={4} onClick={(e) => e.stopPropagation()}>
              <Tooltip title="Edit">
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined style={{ color: BRAND }} />}
                  aria-label="Edit vendor"
                  onClick={() => navigate(`${base}/edit/${row.id}`)}
                />
              </Tooltip>
              {isSystemAdmin ? (
                <Popconfirm
                  title="Delete vendor?"
                  description="This soft-deletes the vendor. Existing POs are kept."
                  okText="Delete"
                  okButtonProps={{ danger: true, loading: isDeleting }}
                  onConfirm={() => handleDelete(row.id)}
                >
                  <Tooltip title="Delete">
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label="Delete vendor"
                    />
                  </Tooltip>
                </Popconfirm>
              ) : null}
              <Dropdown menu={{ items: moreItems }} trigger={["click"]}>
                <Tooltip title="More actions">
                  <Button
                    type="text"
                    size="small"
                    icon={<MoreOutlined />}
                    aria-label="More actions"
                  />
                </Tooltip>
              </Dropdown>
            </Space>
          );
        },
      },
    ],
    [
      navigate,
      isSystemAdmin,
      handleToggleActive,
      handleDelete,
      isDeleting,
    ],
  );

  const body = (
    <>

      <PageShell
        embedded={embedded}
        title="Vendors"
        subtitle="Suppliers used on purchase orders"
        roleTag="Procurement"
        backPath={homePath}
        extra={
          <PageActionBar>
            <Button
              icon={<ShoppingCartOutlined />}
              onClick={() => navigate(poBase)}
            >
              Purchase Orders
            </Button>
            {canCreate && (
              <Button icon={<UploadOutlined />} onClick={() => setBulkOpen(true)}>
                Bulk upload
              </Button>
            )}
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderColor: BRAND }}
                onClick={() => navigate(`${base}/new`)}
              >
                New Vendor
              </Button>
            )}
          </PageActionBar>
        }
      >
        <FilterBar
          extra={
            <>
              {hasFilters && (
                <Button
                  type="link"
                  danger
                  icon={<ClearOutlined />}
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("active");
                    setPage(1);
                  }}
                >
                  Clear
                </Button>
              )}
              <Text type="secondary" style={{ fontSize: 12 }}>
                {meta?.total != null
                  ? `${meta.total} vendor${meta.total === 1 ? "" : "s"}`
                  : null}
              </Text>
            </>
          }
        >
          <Input
            allowClear
            placeholder="Search name, code, phone, GST, service, brand…"
            prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
            style={{ width: 320, maxWidth: "100%", borderRadius: 8 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={statusFilter}
            style={{ width: 140 }}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
              { value: "all", label: "All statuses" },
            ]}
          />
        </FilterBar>

        <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
          <DataTable
            dataSource={rows}
            columns={columns}
            meta={meta}
            loading={isFetching || isUpdating}
            rowKey="id"
            scroll={{ x: 1180 }}
            onChange={(p, l) => {
              setPage(p);
              setLimit(l);
            }}
            onRow={(row) => ({
              onClick: () => setViewVendor(row),
              style: { cursor: "pointer" },
            })}
            locale={{
              emptyText: (
                <Flex vertical align="center" gap={8} style={{ padding: 40 }}>
                  <ContainerOutlined
                    style={{ fontSize: 32, color: "#94a3b8" }}
                  />
                  <Text strong style={{ fontSize: 15 }}>
                    {hasFilters ? "No matching vendors" : "No vendors yet"}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    {hasFilters
                      ? "Try a different search or status filter"
                      : "Add a supplier to use on purchase orders"}
                  </Text>
                  {!hasFilters && canCreate && (
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      style={{
                        marginTop: 8,
                        background: BRAND,
                        borderColor: BRAND,
                      }}
                      onClick={() => navigate(`${base}/new`)}
                    >
                      Create your first vendor
                    </Button>
                  )}
                </Flex>
              ),
            }}
          />
        </Card>

        <Drawer
          title={viewVendor?.name || "Vendor details"}
          open={Boolean(viewVendor)}
          onClose={() => setViewVendor(null)}
          width={420}
          extra={
            viewVendor ? (
              <Space>
                <Button
                  icon={<EditOutlined />}
                  onClick={() => {
                    const id = viewVendor.id;
                    setViewVendor(null);
                    navigate(`${base}/edit/${id}`);
                  }}
                >
                  Edit
                </Button>
              </Space>
            ) : null
          }
        >
          {viewVendor && (
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="Code">
                {viewVendor.code || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                {viewVendor.isActive === false ? (
                  <Tag>Inactive</Tag>
                ) : (
                  <Tag color="green">Active</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Contact">
                {viewVendor.contactName || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Contact No">
                {viewVendor.phone || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Secondary Contact No">
                {viewVendor.secondaryPhone || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Email">
                {viewVendor.email || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Secondary Email">
                {viewVendor.secondaryEmail || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="GST">
                {viewVendor.gstNumber || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Address">
                {viewVendor.address || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="City">
                {viewVendor.city || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="State">
                {viewVendor.state || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="PIN">
                {viewVendor.pincode || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Services">
                {(viewVendor.services || []).length ? (
                  <Space size={[4, 4]} wrap>
                    {viewVendor.services.map((s) => (
                      <Tag key={s} color="blue">
                        {s}
                      </Tag>
                    ))}
                  </Space>
                ) : (
                  "—"
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Brands">
                {(viewVendor.brands || []).length ? (
                  <Space size={[4, 4]} wrap>
                    {viewVendor.brands.map((b) => (
                      <Tag key={b} color="cyan">
                        {b}
                      </Tag>
                    ))}
                  </Space>
                ) : (
                  "—"
                )}
              </Descriptions.Item>
            </Descriptions>
          )}
        </Drawer>
      </PageShell>

      <BulkImportModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk upload vendors"
        templateUrl="/purchase-orders/vendors/template"
        uploadUrl="/purchase-orders/vendors/upload"
        templateFilename="vendor-bulk-template.xlsx"
        entityLabel="vendors"
        accent={BRAND}
        requiredFields={["Vendor Name", "Services", "Brands"]}
        optionalFields={[
          "Contact Person",
          "Primary Contact No",
          "Secondary Contact No",
          "Primary Email",
          "Secondary Email",
          "GST Number",
          "City",
          "State",
          "Address",
          "PIN Code",
        ]}
        tips={[
          "Fill only tab 1_Fill_Vendors. Vendor code is auto-created.",
          "Only Vendor Name is required. Keep the blue header row.",
          "Upload the whole .xlsx — help tabs are ignored automatically.",
        ]}
        onSuccess={() => refetch()}
      />
        </>
  );

  if (embedded) return body;

  return <AppLayout>{body}</AppLayout>;
}
