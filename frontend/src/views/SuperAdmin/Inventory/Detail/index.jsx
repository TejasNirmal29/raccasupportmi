import React, { useMemo, useState } from "react";
import {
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
  Tooltip,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  PlusCircleOutlined,
  MinusCircleOutlined,
  InboxOutlined,
  AppstoreOutlined,
  ShoppingCartOutlined,
} from "@ant-design/icons";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import {
  useGetInventoryItemQuery,
  useDeleteInventoryItemMutation,
  useListInventorySerialsQuery,
  useAddInventoryStockMutation,
  useSubtractInventoryStockMutation,
} from "@redux/api/inventoryApi";
import InventorySerialNumbersCard from "../SerialNumbersCard";
import StockAdjustModal from "../StockAdjustModal";
import RegisterSaleModal from "../RegisterSaleModal";
import {
  formatInventoryPrice,
  stockStatus,
  STOCK_STATUS_COLORS,
  ITEM_ACTIVE_COLORS,
} from "../inventoryUtils";
import { inventoryBasePath } from "../inventoryPaths";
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
  const notify = useNotifier();
  const [modal, contextHolder] = Modal.useModal();
  const { can, isSystemAdmin } = useModulePermission();
  const {
    branchQueryParam,
    createBranchId,
    selectedBranch,
    branches,
  } = useBranch();
  const [stockOpen, setStockOpen] = useState(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [stockForm] = Form.useForm();

  const scopedToBranch =
    Boolean(branchQueryParam) && branchQueryParam !== "all";
  const queryBranchId = scopedToBranch ? branchQueryParam : undefined;

  const { data: response, isLoading } = useGetInventoryItemQuery(
    { id, branchId: queryBranchId },
    { skip: !id },
  );
  const { data: serialsRes } = useListInventorySerialsQuery(
    { id, branchId: queryBranchId },
    { skip: !id },
  );
  const [deleteInventoryItem, { isLoading: deleting }] =
    useDeleteInventoryItemMutation();
  const [addStock, { isLoading: adding }] = useAddInventoryStockMutation();
  const [subtractStock, { isLoading: subtracting }] =
    useSubtractInventoryStockMutation();

  const item = response?.data;
  const serials = serialsRes?.data ?? [];
  const hasSerials = serials.length > 0;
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
    Boolean(createBranchId || branches.length) &&
    can(MODULE.INVENTORY, "edit");
  const canEditItem = can(MODULE.INVENTORY, "edit");

  const handleDelete = async () => {
    try {
      await deleteInventoryItem(id).unwrap();
      notify("success", { message: "Inventory item archived" });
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
      title: "Archive inventory item?",
      content: `Archive ${item?.name ?? "this item"}? Serial numbers will be retired but history is kept.`,
      okText: "Archive",
      okButtonProps: { danger: true },
      onOk: handleDelete,
    });
  };

  const openStock = (mode) => {
    stockForm.resetFields();
    stockForm.setFieldsValue({
      branchId: createBranchId || undefined,
      quantity: 1,
      reason: undefined,
    });
    setStockOpen(mode);
  };

  const submitStock = async () => {
    try {
      const values = await stockForm.validateFields();
      const branchName =
        branches.find((b) => b.id === values.branchId)?.name || "branch";
      const payload = {
        id,
        branchId: values.branchId,
        quantity: values.quantity,
        reason: values.reason || null,
      };
      if (stockOpen === "add") {
        await addStock(payload).unwrap();
        notify("success", {
          message: "Stock added",
          description: `+${values.quantity} added to ${branchName}`,
        });
      } else {
        await subtractStock(payload).unwrap();
        notify("success", {
          message: "Stock subtracted",
          description: `−${values.quantity} removed from ${branchName}`,
        });
      }
      setStockOpen(null);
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
          title="Inventory Item"
          subtitle="Loading..."
          roleTag="Inventory"
          backPath={base}
        >
          <PageLoading tip="Loading item…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (!item) {
    return (
      <AppLayout>
        <PageShell
          title="Inventory Item"
          subtitle="Not found"
          roleTag="Inventory"
          backPath={base}
        >
          <PageEmpty
            title="Item not found"
            description="This inventory item could not be loaded."
            actionLabel="Back to inventory"
            onAction={() => navigate(base)}
          />
        </PageShell>
      </AppLayout>
    );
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
        title={item.name || "Inventory Item"}
        subtitle={
          [item.sku, item.unit].filter(Boolean).join(" · ") ||
          "Inventory details"
        }
        roleTag="Inventory"
        backPath={base}
        extra={
          <PageActionBar>
            {canAdjust && (
              <Button
                type="primary"
                icon={<PlusCircleOutlined />}
                onClick={() => openStock("add")}
                aria-label="Add stock"
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Add stock
              </Button>
            )}
            {canAdjust && (
              <Button
                icon={<MinusCircleOutlined />}
                onClick={() => openStock("subtract")}
                aria-label="Subtract stock"
              >
                Subtract
              </Button>
            )}
            {canEditItem && (
              <Tooltip title={!createBranchId ? "Select a branch in the header to register a sale" : undefined}>
                <Button
                  icon={<ShoppingCartOutlined />}
                  onClick={() => setSaleOpen(true)}
                  aria-label="Register sale"
                  disabled={!createBranchId || !hasSerials}
                >
                  Register Sale
                </Button>
              </Tooltip>
            )}
            {canEditItem && (
              <Button
                icon={<EditOutlined />}
                onClick={() => navigate(`${base}/${id}/edit`)}
                aria-label="Edit item"
              >
                Edit
              </Button>
            )}
            {isSystemAdmin && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                onClick={confirmDelete}
                aria-label="Archive item"
              >
                Archive
              </Button>
            )}
          </PageActionBar>
        }
      >
        {contextHolder}

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} md={8}>
            <Card size="small">
              <Statistic
                title={
                  scopedToBranch && branchMeta
                    ? `Stock · ${branchMeta.name}`
                    : "Total stock (all branches)"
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
                </Text>
              ) : null}
            </Card>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Card size="small">
              <Statistic
                title="Serial numbers"
                value={serials.length}
                prefix={<AppstoreOutlined />}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {serials.filter((s) => s.status === "IN_STOCK").length} in stock
              </Text>
            </Card>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Card size="small">
              <Statistic
                title="Price per unit"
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

        {!scopedToBranch ? (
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

        <Card title="Item details" bordered={false} style={{ borderRadius: 12 }}>
          <Descriptions column={{ xs: 1, sm: 2, md: 3 }} bordered size="small">
            <Descriptions.Item label="Name">{item.name || "—"}</Descriptions.Item>
            <Descriptions.Item label="SKU">{item.sku || "—"}</Descriptions.Item>
            <Descriptions.Item label="Unit">{item.unit || "—"}</Descriptions.Item>
            <Descriptions.Item label="Category">
              {item.productCategory?.name || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Price per unit">
              {formatInventoryPrice(item.unitPrice) ?? "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Status">
              {item.isActive === false ? (
                <StatusTag status="INACTIVE" label="Inactive" colors={ITEM_ACTIVE_COLORS} />
              ) : (
                <StatusTag status="ACTIVE" label="Active" colors={ITEM_ACTIVE_COLORS} />
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Description" span={3}>
              <Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                {item.description || "—"}
              </Paragraph>
            </Descriptions.Item>
          </Descriptions>
        </Card>

        <InventorySerialNumbersCard itemId={id} listBranchId={queryBranchId} />
      </PageShell>

      <StockAdjustModal
        mode={stockOpen}
        open={Boolean(stockOpen)}
        form={stockForm}
        loading={adding || subtracting}
        onCancel={() => setStockOpen(null)}
        onSubmit={submitStock}
        itemId={id}
        itemName={item.name}
        itemUnit={item.unit}
        reorderLevel={item.reorderLevel}
        fallbackQty={
          scopedToBranch
            ? (item.branchQuantity ?? 0)
            : (totalStock ?? 0)
        }
      />

      <RegisterSaleModal
        itemId={id}
        serials={serials}
        open={saleOpen}
        onClose={() => setSaleOpen(false)}
      />
    </AppLayout>
  );
}
