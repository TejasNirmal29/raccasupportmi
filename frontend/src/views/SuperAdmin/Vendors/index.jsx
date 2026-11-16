// src/views/SuperAdmin/Vendors/index.jsx
import React, { useCallback, useMemo, useState } from "react";
import {
  Avatar,
  Alert,
  Button,
  Card,
  Descriptions,
  Drawer,
  Dropdown,
  Flex,
  Input,
  Modal,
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
  WarningOutlined,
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
  usePreviewPermanentVendorDeleteMutation,
  usePermanentlyDeleteVendorsMutation,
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
  const [selectedVendorIds, setSelectedVendorIds] = useState([]);
  const [selectedVendorRecords, setSelectedVendorRecords] = useState({});
  const [permanentDeleteOpen, setPermanentDeleteOpen] = useState(false);
  const [permanentDeletePreview, setPermanentDeletePreview] = useState(null);
  const [permanentDeleteConfirmation, setPermanentDeleteConfirmation] =
    useState("");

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
  const [previewPermanentVendorDelete, { isLoading: isPreviewingDelete }] =
    usePreviewPermanentVendorDeleteMutation();
  const [permanentlyDeleteVendors, { isLoading: isPermanentlyDeleting }] =
    usePermanentlyDeleteVendorsMutation();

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

  const handlePreviewPermanentDelete = useCallback(async () => {
    const targets = selectedVendorIds
      .map((id) => selectedVendorRecords[id])
      .filter(Boolean)
      .map(({ id, name }) => ({ id, name }));
    if (targets.length !== selectedVendorIds.length || targets.length === 0) {
      notify("error", {
        message: "Refresh the vendor selection",
        description: "One or more selected vendors are no longer available.",
      });
      return;
    }

    try {
      const response = await previewPermanentVendorDelete({ targets }).unwrap();
      setPermanentDeletePreview(response?.data ?? null);
      setPermanentDeleteConfirmation("");
      setPermanentDeleteOpen(true);
    } catch (err) {
      notify("error", {
        message: "Could not check deletion eligibility",
        description: Helpers.errorHandler(err),
      });
    }
  }, [
    selectedVendorIds,
    selectedVendorRecords,
    previewPermanentVendorDelete,
    notify,
  ]);

  const handlePermanentDelete = useCallback(async () => {
    if (!permanentDeletePreview?.eligible) return;
    try {
      const response = await permanentlyDeleteVendors({
        targets: permanentDeletePreview.targets.map(({ id, name }) => ({
          id,
          name,
        })),
        confirmation: permanentDeletePreview.confirmation,
      }).unwrap();
      const deletedNames = (response?.data?.deletedVendors ?? [])
        .map(({ name }) => name)
        .join(", ");
      notify("success", {
        message: "Vendors permanently deleted",
        description: `${deletedNames} · recoverable audit snapshots retained`,
      });
      const deletedIds = new Set(
        (response?.data?.deletedVendors ?? []).map(({ id }) => id),
      );
      if (viewVendor && deletedIds.has(viewVendor.id)) setViewVendor(null);
      setSelectedVendorIds([]);
      setSelectedVendorRecords({});
      setPermanentDeleteOpen(false);
      setPermanentDeletePreview(null);
      setPermanentDeleteConfirmation("");
    } catch (err) {
      notify("error", {
        message: "Permanent deletion failed",
        description: Helpers.errorHandler(err),
      });
      // Re-run the eligibility check after a conflict so the modal never
      // displays a stale preview as safe to execute.
      try {
        const response = await previewPermanentVendorDelete({
          targets: permanentDeletePreview.targets.map(({ id, name }) => ({
            id,
            name,
          })),
        }).unwrap();
        setPermanentDeletePreview(response?.data ?? null);
        setPermanentDeleteConfirmation("");
      } catch {
        setPermanentDeletePreview(null);
        setPermanentDeleteOpen(false);
      }
    }
  }, [
    permanentDeletePreview,
    permanentlyDeleteVendors,
    previewPermanentVendorDelete,
    notify,
    viewVendor,
  ]);

  const rowSelection = useMemo(
    () =>
      isSystemAdmin
        ? {
            selectedRowKeys: selectedVendorIds,
            preserveSelectedRowKeys: true,
            getCheckboxProps: (row) => ({
              disabled:
                selectedVendorIds.length >= 10 &&
                !selectedVendorIds.includes(row.id),
            }),
            onChange: (keys) => {
              const selected = new Set(keys);
              setSelectedVendorIds(keys);
              setSelectedVendorRecords((current) => {
                const next = { ...current };
                rows.forEach((row) => {
                  if (selected.has(row.id)) next[row.id] = row;
                  else delete next[row.id];
                });
                return next;
              });
            },
          }
        : undefined,
    [isSystemAdmin, selectedVendorIds, rows],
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
            {isSystemAdmin && selectedVendorIds.length > 0 ? (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={isPreviewingDelete}
                onClick={handlePreviewPermanentDelete}
              >
                Review permanent deletion ({selectedVendorIds.length})
              </Button>
            ) : null}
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
            rowSelection={rowSelection}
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

        <Modal
          title="Permanently delete selected vendors?"
          open={permanentDeleteOpen}
          onCancel={() => {
            if (isPermanentlyDeleting) return;
            setPermanentDeleteOpen(false);
            setPermanentDeletePreview(null);
            setPermanentDeleteConfirmation("");
          }}
          onOk={handlePermanentDelete}
          okText={`Permanently delete ${permanentDeletePreview?.targets?.length ?? 0}`}
          okButtonProps={{
            danger: true,
            loading: isPermanentlyDeleting,
            disabled:
              !permanentDeletePreview?.eligible ||
              permanentDeleteConfirmation !== permanentDeletePreview?.confirmation,
          }}
          cancelButtonProps={{ disabled: isPermanentlyDeleting }}
          destroyOnHidden
          width={620}
        >
          <Flex vertical gap={14}>
            {permanentDeletePreview?.checkedAt ? (
              <Text type="secondary">
                Eligibility checked {new Date(permanentDeletePreview.checkedAt).toLocaleString()};
                the server checks again before deleting.
              </Text>
            ) : null}
            <Alert
              type="warning"
              showIcon
              icon={<WarningOutlined />}
              message="This permanently removes the vendor rows. This action cannot be undone in the app."
              description="A recoverable snapshot will be written to the audit log in the same transaction. Any linked purchase order, purchase enquiry, or existing audit reference blocks the entire deletion."
            />
            {permanentDeletePreview?.targets?.map((vendor) => (
              <Card key={vendor.id} size="small" styles={{ body: { padding: 12 } }}>
                <Flex vertical gap={6}>
                  <Text strong>{vendor.name}</Text>
                  <Text code copyable>{vendor.id}</Text>
                  <Text type="secondary">Vendor code: {vendor.code || "—"}</Text>
                  <Text type={vendor.eligible ? "success" : "danger"}>
                    Purchase orders: {vendor.dependencies.purchaseOrders} ·
                    Enquiries: {vendor.dependencies.purchaseEnquiries} ·
                    Existing audit references: {vendor.dependencies.auditReferences}
                  </Text>
                </Flex>
              </Card>
            ))}
            {permanentDeletePreview && !permanentDeletePreview.eligible ? (
              <Alert
                type="error"
                showIcon
                message="Deletion blocked"
                description="At least one selected vendor has linked history. No records will be removed."
              />
            ) : null}
            <div>
              <Text strong>Type the exact vendor IDs shown above, separated by comma, to confirm.</Text>
              <Input
                aria-label="Type the vendor IDs to confirm permanent deletion"
                autoComplete="off"
                spellCheck={false}
                value={permanentDeleteConfirmation}
                onChange={(event) =>
                  setPermanentDeleteConfirmation(event.target.value)
                }
                placeholder={permanentDeletePreview?.confirmation || "Vendor IDs"}
                disabled={!permanentDeletePreview?.eligible || isPermanentlyDeleting}
              />
            </div>
          </Flex>
        </Modal>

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
