import React, { useMemo, useState } from "react";
import {
  Alert,
  Descriptions,
  Button,
  Modal,
  Form,
  Card,
  Row,
  Col,
  Statistic,
  Typography,
  Table,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  PlusCircleOutlined,
  ExportOutlined,
  InboxOutlined,
  AppstoreOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import {
  useGetInventoryItemQuery,
  useListInventorySerialsQuery,
  useAddInventoryStockMutation,
  useDeleteInventoryItemMutation,
  useUpdateInventoryItemMutation,
} from "@redux/api/inventoryApi";
import InventorySerialNumbersCard from "../SerialNumbersCard";
import StockAdjustModal, { parseSerialLines } from "../StockAdjustModal";
import StockOutModal from "../StockOutModal";
import AddToInventoryModal from "../AddToInventoryModal";
import {
  formatInventoryPrice,
  stockStatus,
  STOCK_STATUS_COLORS,
  ITEM_ACTIVE_COLORS,
} from "../inventoryUtils";
import {
  inventoryBasePath,
  isProductsCatalogPath,
  inventoryStockPath,
  productsCatalogPath,
} from "../inventoryPaths";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { PageLoading, PageEmpty } from "@components/PageStates";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";

const { Text, Paragraph } = Typography;
const BRAND = "var(--brand, #701a40)";

export default function InventoryDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = inventoryBasePath(pathname);
  const catalogMode = isProductsCatalogPath(pathname);
  const stockBase = inventoryStockPath(pathname);
  const catalogBase = productsCatalogPath(pathname);
  const notify = useNotifier();
  const [modal, contextHolder] = Modal.useModal();
  const { can, isSystemAdmin, isTechnician } = useModulePermission();
  const {
    branchQueryParam,
    createBranchId,
    selectedBranch,
    branches,
  } = useBranch();
  const [addOpen, setAddOpen] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const [addToInvOpen, setAddToInvOpen] = useState(false);
  const [stockForm] = Form.useForm();

  const scopedToBranch =
    Boolean(branchQueryParam) && branchQueryParam !== "all";
  const queryBranchId = scopedToBranch ? branchQueryParam : undefined;

  const { data: response, isLoading } = useGetInventoryItemQuery(
    { id, branchId: queryBranchId },
    { skip: !id },
  );
  const item = response?.data;
  const tracksInventory = item?.trackInventory !== false;
  const { data: serialsRes } = useListInventorySerialsQuery(
    { id, branchId: queryBranchId },
    { skip: !id || !tracksInventory },
  );
  const [addStock, { isLoading: adding }] = useAddInventoryStockMutation();
  const [deleteInventoryItem, { isLoading: deleting }] =
    useDeleteInventoryItemMutation();
  const [updateItem, { isLoading: addingToInventory }] =
    useUpdateInventoryItemMutation();

  const serials = serialsRes?.data ?? [];
  const inStockSerials = useMemo(
    () => serials.filter((s) => s.status === "IN_STOCK"),
    [serials],
  );
  const soldSerials = useMemo(
    () => serials.filter((s) => s.status === "SOLD"),
    [serials],
  );
  const branchMeta =
    selectedBranch || branches.find((b) => b.id === createBranchId);

  const branchStocks = useMemo(() => {
    if (!item) return [];
    if (scopedToBranch) {
      const qty =
        item.branchQuantity != null ? Number(item.branchQuantity) : 0;
      return [
        {
          branchId: branchQueryParam,
          quantity: qty,
          branch: branchMeta
            ? {
                id: branchMeta.id,
                name: branchMeta.name,
                code: branchMeta.code,
              }
            : null,
        },
      ];
    }
    return item.branchStocks ?? [];
  }, [item, scopedToBranch, branchQueryParam, branchMeta]);

  const totalStock = useMemo(() => {
    if (scopedToBranch) {
      return item?.branchQuantity != null ? Number(item.branchQuantity) : null;
    }
    if (item?.totalQuantity != null) return Number(item.totalQuantity);
    return branchStocks.reduce((sum, s) => sum + Number(s.quantity || 0), 0);
  }, [scopedToBranch, item, branchStocks]);

  const totalStatus = stockStatus(totalStock, item?.reorderLevel);
  const canAdjust =
    !catalogMode &&
    tracksInventory &&
    Boolean(createBranchId || branches.length) &&
    can(MODULE.INVENTORY, "edit");
  const canEditItem = can(MODULE.INVENTORY, "edit");
  const canConfigureInventory = canEditItem && !isTechnician;
  const canDeleteItem = isSystemAdmin && !isTechnician;

  const addToInventory = async ({ requireSerialNumbers, reorderLevel }) => {
    try {
      await updateItem({
        id,
        trackInventory: true,
        requireSerialNumbers,
        reorderLevel,
      }).unwrap();
      notify("success", { message: "Added to Inventory" });
      setAddToInvOpen(false);
      navigate(`${stockBase}/${id}`);
    } catch (err) {
      notify("error", {
        message: "Could not add to Inventory",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteInventoryItem(id).unwrap();
      notify("success", { message: "Product deleted" });
      navigate(base);
    } catch (err) {
      notify("error", {
        message: "Delete failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const confirmDelete = () => {
    modal.confirm({
      title: "Delete product?",
      content: `Delete ${item?.name ?? "this product"}? Only Super Admin can delete products. History is kept.`,
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: handleDelete,
    });
  };

  const openAdd = () => {
    stockForm.resetFields();
    stockForm.setFieldsValue({
      branchId: createBranchId || undefined,
      quantity: 1,
      serialText: "",
      reason: undefined,
    });
    setAddOpen(true);
  };

  const submitAdd = async () => {
    try {
      const values = await stockForm.validateFields();
      const requireSerials = item.requireSerialNumbers !== false;
      const serialNumbers = requireSerials
        ? parseSerialLines(values.serialText)
        : undefined;
      const branchName =
        branches.find((b) => b.id === values.branchId)?.name || "branch";
      await addStock({
        id,
        branchId: values.branchId,
        quantity: values.quantity,
        ...(requireSerials ? { serialNumbers } : {}),
        reason: values.reason || null,
      }).unwrap();
      notify("success", {
        message: "Stock added",
        description: requireSerials
          ? `+${values.quantity} serial(s) added to ${branchName}`
          : `+${values.quantity} quantity added to ${branchName}`,
      });
      setAddOpen(false);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Stock update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Product"
          subtitle="Loading..."
          roleTag="Products"
          backPath={base}
        >
          <PageLoading tip="Loading product…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (!item) {
    return (
      <AppLayout>
        <PageShell
          title="Product"
          subtitle="Not found"
          roleTag="Products"
          backPath={base}
        >
          <PageEmpty
            title="Product not found"
            description="This product could not be loaded."
            actionLabel="Back to products"
            onAction={() => navigate(base)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  if (!catalogMode && item.trackInventory === false) {
    return <Navigate to={`${catalogBase}/${id}`} replace />;
  }

  const stockColumns = [
    {
      title: "Branch",
      key: "branch",
      render: (_, row) =>
        row.branch?.name
          ? `${row.branch.name}${row.branch.code ? ` (${row.branch.code})` : ""}`
          : row.branchId || "—",
    },
    {
      title: "Qty",
      dataIndex: "quantity",
      key: "quantity",
      width: 100,
      render: (v) => Number(v ?? 0),
    },
    {
      title: "Status",
      key: "status",
      width: 130,
      render: (_, row) => {
        const s = stockStatus(row.quantity, item.reorderLevel);
        return (
          <StatusTag
            status={s.key}
            label={s.label}
            colors={STOCK_STATUS_COLORS}
          />
        );
      },
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title={item.name || "Product"}
        subtitle={
          [item.sku, item.unit].filter(Boolean).join(" · ") ||
          "Product details"
        }
        roleTag={catalogMode ? "Products" : "Inventory"}
        backPath={base}
        extra={
          <PageActionBar>
            {catalogMode && canConfigureInventory && item.trackInventory === false ? (
              <Button
                type="primary"
                icon={<InboxOutlined />}
                onClick={() => setAddToInvOpen(true)}
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Add to Inventory
              </Button>
            ) : null}
            {catalogMode && item.trackInventory !== false ? (
              <Button
                icon={<InboxOutlined />}
                onClick={() => navigate(`${stockBase}/${id}`)}
              >
                Open inventory
              </Button>
            ) : null}
            {canAdjust && (
              <Button
                type="primary"
                icon={<PlusCircleOutlined />}
                onClick={openAdd}
                aria-label="Add stock"
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Add stock
              </Button>
            )}
            {canAdjust && (
              <Button
                icon={<ExportOutlined />}
                onClick={() => setOutOpen(true)}
                aria-label="Stock out"
              >
                Out
              </Button>
            )}
            {canEditItem ? (
              <Button
                icon={<EditOutlined />}
                onClick={() => navigate(`${catalogBase}/${id}/edit`)}
                aria-label="Edit product"
              >
                Edit product
              </Button>
            ) : null}
            {canConfigureInventory && !catalogMode && tracksInventory ? (
              <Button
                icon={<SettingOutlined />}
                onClick={() => navigate(`${stockBase}/${id}/edit`)}
                aria-label="Inventory settings"
              >
                Settings
              </Button>
            ) : null}
            {canDeleteItem && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                onClick={confirmDelete}
                aria-label="Delete item"
              >
                Delete
              </Button>
            )}
          </PageActionBar>
        }
      >
        {contextHolder}
        {isTechnician && tracksInventory && !catalogMode && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 8 }}
            message="View-only catalog"
            description="You can add stock, take stock out, and delete in-stock serial numbers. Item details (name, SKU, price) cannot be changed."
          />
        )}
        {catalogMode && item.trackInventory === false ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 8 }}
            message="Not in Inventory"
            description="This product is in the catalog only. Add it to Inventory when you need to track stock."
          />
        ) : null}
        {tracksInventory && !catalogMode ? (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} md={8}>
            <Card size="small">
              <Statistic
                title={
                  scopedToBranch && branchMeta
                    ? `In stock · ${branchMeta.name}`
                    : "In stock (all branches)"
                }
                value={totalStock == null ? "—" : totalStock}
                prefix={<InboxOutlined />}
                suffix={
                  totalStock != null ? (
                    <StatusTag
                      status={totalStatus.key}
                      label={totalStatus.label}
                      colors={STOCK_STATUS_COLORS}
                      style={{ marginLeft: 8 }}
                    />
                  ) : null
                }
              />
              {item.unit ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Unit: {item.unit}
                  {soldSerials.length > 0
                    ? ` · ${soldSerials.length} sold out`
                    : ""}
                </Text>
              ) : soldSerials.length > 0 ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {soldSerials.length} sold out
                </Text>
              ) : null}
            </Card>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Card size="small">
              <Statistic
                title="Serials in stock"
                value={inStockSerials.length}
                prefix={<AppstoreOutlined />}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {(() => {
                  const qtyOnly = Math.max(
                    0,
                    Number(totalStock ?? 0) - inStockSerials.length,
                  );
                  if (inStockSerials.length === 0 && Number(totalStock) > 0) {
                    return "Quantity-only stock — no serial numbers";
                  }
                  if (qtyOnly > 0 && inStockSerials.length > 0) {
                    return `${inStockSerials.length} serialized · ${qtyOnly} without serials`;
                  }
                  if (soldSerials.length > 0) {
                    return `${soldSerials.length} sold · ${serials.length} total on record`;
                  }
                  if (serials.length > inStockSerials.length) {
                    return `${serials.length} total on record`;
                  }
                  if (Number(totalStock) === 0) {
                    return "No units in stock";
                  }
                  return "Matches branch stock qty";
                })()}
              </Text>
            </Card>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Card size="small">
              <Statistic
                title="Selling price"
                value={formatInventoryPrice(item.unitPrice) ?? "—"}
              />
              {item.reorderLevel != null ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Reorder at {item.reorderLevel}
                  {item.unit ? ` ${item.unit}` : ""}
                </Text>
              ) : null}
            </Card>
          </Col>
        </Row>
        ) : !catalogMode ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 8 }}
            message="Non-stock product"
            description="Inventory tracking is off for this product. It can appear on quotes and POs but will not receive stock."
          />
        ) : null}

        {tracksInventory && !scopedToBranch && !catalogMode ? (
          <Card
            title="Stock by branch"
            bordered={false}
            style={{ borderRadius: 12, marginBottom: 16 }}
          >
            {branchStocks.length === 0 ? (
              <Text type="secondary">
                No stock recorded at any branch yet. Use Add stock to put
                quantity into a branch.
              </Text>
            ) : (
              <Table
                rowKey="branchId"
                size="small"
                pagination={false}
                columns={stockColumns}
                dataSource={branchStocks}
              />
            )}
          </Card>
        ) : null}

        <Card title="Product details" bordered={false} style={{ borderRadius: 12 }}>
          <Descriptions column={{ xs: 1, sm: 2, md: 3 }} bordered size="small">
            <Descriptions.Item label="Name">{item.name || "—"}</Descriptions.Item>
            <Descriptions.Item label="SKU">{item.sku || "—"}</Descriptions.Item>
            <Descriptions.Item label="HSN">{item.hsnSac || "—"}</Descriptions.Item>
            <Descriptions.Item label="Unit">{item.unit || "—"}</Descriptions.Item>
            <Descriptions.Item label="Category">
              {item.productCategory?.name || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Selling price">
              {formatInventoryPrice(item.unitPrice) ?? "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Purchase price">
              {formatInventoryPrice(item.purchasePrice) ?? "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Default GST %">
              {item.defaultGstRate != null ? `${item.defaultGstRate}%` : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Default warranty">
              {item.defaultWarrantyMonths != null
                ? `${item.defaultWarrantyMonths} mo`
                : "—"}
            </Descriptions.Item>
            {!catalogMode && tracksInventory ? (
              <Descriptions.Item label="Serial numbers">
                {item.requireSerialNumbers !== false ? "Required" : "Not required"}
              </Descriptions.Item>
            ) : null}
            {!catalogMode && tracksInventory ? (
              <Descriptions.Item label="Reorder level">
                {item.reorderLevel != null ? item.reorderLevel : "—"}
              </Descriptions.Item>
            ) : null}
            {!catalogMode ? (
            <Descriptions.Item label="Status">
              {item.isActive === false ? (
                <StatusTag
                  status="INACTIVE"
                  label="Inactive"
                  colors={ITEM_ACTIVE_COLORS}
                />
              ) : (
                <StatusTag
                  status="ACTIVE"
                  label="Active"
                  colors={ITEM_ACTIVE_COLORS}
                />
              )}
            </Descriptions.Item>
            ) : null}
            <Descriptions.Item label="Description" span={3}>
              <Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                {item.description || "—"}
              </Paragraph>
            </Descriptions.Item>
          </Descriptions>
        </Card>

        {!catalogMode && tracksInventory && item.requireSerialNumbers !== false ? (
        <InventorySerialNumbersCard itemId={id} listBranchId={queryBranchId} />
        ) : !catalogMode && tracksInventory ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, borderRadius: 8 }}
            message="Quantity-only tracking"
            description="This product does not require serial numbers. Stock is tracked by quantity only."
          />
        ) : null}
      </PageShell>

      <StockAdjustModal
        open={addOpen}
        form={stockForm}
        loading={adding}
        onCancel={() => setAddOpen(false)}
        onSubmit={submitAdd}
        itemId={id}
        itemName={item.name}
        itemUnit={item.unit}
        reorderLevel={item.reorderLevel}
        requireSerialNumbers={item.requireSerialNumbers}
        fallbackQty={
          scopedToBranch ? (item.branchQuantity ?? 0) : (totalStock ?? 0)
        }
      />

      <StockOutModal
        open={outOpen}
        onClose={() => setOutOpen(false)}
        itemId={id}
        itemName={item.name}
        itemUnit={item.unit}
        reorderLevel={item.reorderLevel}
        requireSerialNumbers={item.requireSerialNumbers}
        hasProductCategory={Boolean(
          item.productCategoryId || item.productCategory?.id,
        )}
        fallbackQty={
          scopedToBranch ? (item.branchQuantity ?? 0) : (totalStock ?? 0)
        }
      />

      <AddToInventoryModal
        open={addToInvOpen}
        productName={item.name}
        loading={addingToInventory}
        onCancel={() => setAddToInvOpen(false)}
        onConfirm={addToInventory}
      />
    </AppLayout>
  );
}
