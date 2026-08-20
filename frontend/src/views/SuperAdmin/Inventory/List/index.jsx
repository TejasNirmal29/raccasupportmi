import React, { useMemo, useState } from "react";
import {
  Input,
  Button,
  Card,
  Flex,
  Typography,
  Select,
  Space,
  Form,
  Row,
  Col,
  Statistic,
  Tooltip,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  PlusCircleOutlined,
  ExportOutlined,
  EditOutlined,
  InboxOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import { useLocation, useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty } from "@components/PageStates";
import {
  useListInventoryItemsQuery,
  useAddInventoryStockMutation,
} from "@redux/api/inventoryApi";
import { useGetProductCategoryOptionsQuery } from "@redux/api/serviceApi";
import { useBranch } from "@contexts/BranchContext";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  formatInventoryPrice,
  stockStatus,
  STOCK_STATUS_COLORS,
  ITEM_ACTIVE_COLORS,
} from "../inventoryUtils";
import StockAdjustModal, { parseSerialLines } from "../StockAdjustModal";
import StockOutModal from "../StockOutModal";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { inventoryBasePath } from "../inventoryPaths";

const { Text } = Typography;
const BRAND = "var(--brand, #701a40)";

export default function InventoryList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = inventoryBasePath(pathname);
  const notify = useNotifier();
  const { can, isTechnician, isSuperAdmin } = useModulePermission();
  const canCreate = can(MODULE.INVENTORY, "create") && isSuperAdmin && !isTechnician;
  const canEditItem = can(MODULE.INVENTORY, "edit") && isSuperAdmin && !isTechnician;
  const {
    branchQueryParam,
    selectedBranch,
    createBranchId,
    branches,
    membershipError,
  } = useBranch();
  const scopedToBranch =
    Boolean(branchQueryParam) && branchQueryParam !== "all";

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [categoryFilter, setCategoryFilter] = useState(undefined);
  const [activeFilter, setActiveFilter] = useState(undefined);
  const [stockFilter, setStockFilter] = useState(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const { data: categoryRes } = useGetProductCategoryOptionsQuery();
  const categoryOptions = useMemo(
    () =>
      (categoryRes?.data ?? []).map((c) => ({ label: c.name, value: c.id })),
    [categoryRes],
  );

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      productCategoryId: categoryFilter,
      isActive:
        activeFilter === "active"
          ? true
          : activeFilter === "inactive"
            ? false
            : undefined,
      branchId: branchQueryParam,
    }),
    [
      page,
      limit,
      debouncedSearch,
      categoryFilter,
      activeFilter,
      branchQueryParam,
    ],
  );

  const { data: response, isFetching } = useListInventoryItemsQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const [addStock, { isLoading: adding }] = useAddInventoryStockMutation();

  const [adjustItem, setAdjustItem] = useState(null);
  const [outState, setOutState] = useState(null); // null | { item? }
  const [stockForm] = Form.useForm();

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;

  const displayRows = useMemo(() => {
    if (!stockFilter) return rows;
    return rows.filter((row) => {
      const qty = scopedToBranch
        ? (row.branchQuantity ?? 0)
        : (row.totalQuantity ?? 0);
      return stockStatus(qty, row.reorderLevel).key === stockFilter;
    });
  }, [rows, stockFilter, scopedToBranch]);

  const hasFilters = Boolean(
    search || categoryFilter || activeFilter || stockFilter,
  );

  const handleReset = () => {
    setSearch("");
    setCategoryFilter(undefined);
    setActiveFilter(undefined);
    setStockFilter(undefined);
    setPage(1);
  };

  const stockSummary = useMemo(() => {
    if (!scopedToBranch) return null;
    let out = 0;
    let low = 0;
    let ok = 0;
    for (const row of rows) {
      const status = stockStatus(row.branchQuantity ?? 0, row.reorderLevel);
      if (status.key === "out") out += 1;
      else if (status.key === "low") low += 1;
      else ok += 1;
    }
    return { out, low, ok, total: rows.length };
  }, [rows, scopedToBranch]);

  const openAdd = (item) => {
    stockForm.resetFields();
    stockForm.setFieldsValue({
      branchId: createBranchId || undefined,
      quantity: 1,
      requireSerials: true,
      serialText: "",
      reason: undefined,
    });
    setAdjustItem(item);
  };

  const submitAdd = async () => {
    if (!adjustItem) return;
    try {
      const values = await stockForm.validateFields();
      const serialNumbers = values.requireSerials
        ? parseSerialLines(values.serialText)
        : undefined;
      const branchName =
        branches.find((b) => b.id === values.branchId)?.name || "branch";
      await addStock({
        id: adjustItem.id,
        branchId: values.branchId,
        quantity: values.quantity,
        ...(values.requireSerials ? { serialNumbers } : {}),
        reason: values.reason || null,
      }).unwrap();
      notify("success", {
        message: `Stock added to ${adjustItem.name}`,
        description: values.requireSerials
          ? `+${values.quantity} serial(s) → ${branchName}`
          : `+${values.quantity} quantity → ${branchName}`,
      });
      setAdjustItem(null);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Stock update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const canAdjust = Boolean(createBranchId || branches.length) && can(MODULE.INVENTORY, "edit");

  const columns = [
    {
      title: "Item",
      dataIndex: "name",
      key: "name",
      render: (_, row) => (
        <Flex vertical gap={2}>
          <Text strong>{row.name || "—"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.sku || "No SKU"}
            {row.unit ? ` · ${row.unit}` : ""}
          </Text>
        </Flex>
      ),
    },
    {
      title: "Category",
      key: "category",
      width: 150,
      render: (_, row) => row.productCategory?.name || "—",
    },
    {
      title: "Price",
      dataIndex: "unitPrice",
      key: "unitPrice",
      width: 110,
      render: (v) => formatInventoryPrice(v) ?? "—",
    },
      {
      title: scopedToBranch ? "Branch stock" : "In stock",
      key: "stock",
      width: 150,
      render: (_, row) => {
        const qty = scopedToBranch
          ? (row.branchQuantity ?? 0)
          : (row.totalQuantity ?? null);
        const status = stockStatus(qty, row.reorderLevel);
        const branchTip =
          !scopedToBranch && Array.isArray(row.branchStocks)
            ? row.branchStocks
                .map(
                  (s) =>
                    `${s.branch?.name || s.branchId}: ${s.quantity}${row.unit ? ` ${row.unit}` : ""}`,
                )
                .join(" · ") || "No branch stock"
            : undefined;
        return (
          <Tooltip title={branchTip}>
            <Space size={8} align="center">
              <Text strong style={{ fontSize: 15 }}>
                {qty == null ? "—" : qty}
              </Text>
              {qty != null ? (
                <StatusTag
                  status={status.key}
                  label={status.label}
                  colors={STOCK_STATUS_COLORS}
                />
              ) : null}
            </Space>
          </Tooltip>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "isActive",
      key: "isActive",
      width: 100,
      render: (isActive) => (
        <StatusTag
          status={isActive === false ? "INACTIVE" : "ACTIVE"}
          label={isActive === false ? "Inactive" : "Active"}
          colors={ITEM_ACTIVE_COLORS}
        />
      ),
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 110,
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space size={0}>
          {canAdjust && (
            <Tooltip title="Add stock">
              <Button
                type="text"
                size="small"
                icon={<PlusCircleOutlined />}
                aria-label="Add stock"
                onClick={() => openAdd(row)}
              />
            </Tooltip>
          )}
          {canAdjust && (
            <Tooltip title="Out">
              <Button
                type="text"
                size="small"
                icon={<ExportOutlined />}
                aria-label="Stock out"
                onClick={() =>
                  setOutState({
                    itemId: row.id,
                    itemName: row.name,
                    itemUnit: row.unit,
                    reorderLevel: row.reorderLevel,
                    hasProductCategory: Boolean(
                      row.productCategoryId || row.productCategory?.id,
                    ),
                    fallbackQty: scopedToBranch
                      ? (row.branchQuantity ?? 0)
                      : 0,
                  })
                }
              />
            </Tooltip>
          )}
          {canEditItem && (
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label="Edit item"
                onClick={() => navigate(`${base}/${row.id}/edit`)}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const emptyCatalog =
    !isFetching &&
    !membershipError &&
    displayRows.length === 0 &&
    !hasFilters &&
    (meta?.total ?? 0) === 0;

  const emptyFiltered =
    !isFetching && !membershipError && displayRows.length === 0 && hasFilters;

  return (
    <AppLayout>
      <PageShell
        title="Inventory"
        subtitle={
          scopedToBranch && selectedBranch
            ? `Branch stock · ${selectedBranch.name} (${selectedBranch.code})`
            : "Catalog, pricing & stock across branches"
        }
        roleTag="Inventory"
        backPath="/super-admin/home"
        extra={
          <PageActionBar>
            {canAdjust && (
              <Button
                icon={<ExportOutlined />}
                onClick={() => setOutState({})}
              >
                Out
              </Button>
            )}
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{
                  background: BRAND,
                  borderColor: BRAND,
                  borderRadius: 8,
                }}
                onClick={() => navigate(`${base}/new`)}
              >
                New Item
              </Button>
            )}
          </PageActionBar>
        }
      >
        <Flex vertical gap="middle">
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
              placeholder="Search name, SKU or serial…"
              prefix={<SearchOutlined />}
              allowClear
              style={{ width: 260 }}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <Select
              allowClear
              placeholder="Category"
              style={{ width: 170 }}
              options={categoryOptions}
              value={categoryFilter}
              onChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
            />
            <Select
              allowClear
              placeholder="Active"
              style={{ width: 130 }}
              value={activeFilter}
              options={[
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
              onChange={(v) => {
                setActiveFilter(v);
                setPage(1);
              }}
            />
            <Select
              allowClear
              placeholder="Stock"
              style={{ width: 150 }}
              value={stockFilter}
              options={[
                { value: "ok", label: "In stock" },
                { value: "low", label: "Low stock" },
                { value: "out", label: "Out of stock" },
              ]}
              onChange={(v) => {
                setStockFilter(v);
                setPage(1);
              }}
            />
          </FilterBar>

          {stockSummary && scopedToBranch ? (
            <Row gutter={[12, 12]}>
              <Col xs={8}>
                <Card size="small" styles={{ body: { padding: "12px 16px" } }}>
                  <Statistic
                    title="On this page"
                    value={stockSummary.total}
                    prefix={<InboxOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={8}>
                <Card size="small" styles={{ body: { padding: "12px 16px" } }}>
                  <Statistic
                    title="In stock"
                    value={stockSummary.ok}
                    valueStyle={{ color: "#16a34a" }}
                  />
                </Card>
              </Col>
              <Col xs={8}>
                <Card size="small" styles={{ body: { padding: "12px 16px" } }}>
                  <Statistic
                    title="Low / out"
                    value={stockSummary.low + stockSummary.out}
                    valueStyle={{
                      color:
                        stockSummary.low + stockSummary.out > 0
                          ? "#dc2626"
                          : undefined,
                    }}
                  />
                </Card>
              </Col>
            </Row>
          ) : null}

          {membershipError ? (
            <PageEmpty
              title="No branch assigned"
              description="Contact an administrator to get branch access."
            />
          ) : emptyCatalog ? (
            <PageEmpty
              title="No inventory items yet"
              description="Create a catalog item, then add stock per branch. Serial numbers are optional."
              actionLabel={canCreate ? "New Item" : undefined}
              onAction={
                canCreate ? () => navigate(`${base}/new`) : undefined
              }
            />
          ) : emptyFiltered ? (
            <PageEmpty
              title="No matching items"
              description="Try clearing filters or adjusting your search."
              actionLabel="Reset filters"
              onAction={handleReset}
            />
          ) : (
            <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
              <DataTable
                dataSource={displayRows}
                columns={columns}
                meta={meta}
                loading={isFetching}
                onChange={(p, l) => {
                  setPage(p);
                  setLimit(l);
                }}
                onRow={(record) => ({
                  onClick: () => navigate(`${base}/${record.id}`),
                  style: { cursor: "pointer" },
                })}
              />
            </Card>
          )}
        </Flex>
      </PageShell>

      <StockAdjustModal
        open={Boolean(adjustItem)}
        form={stockForm}
        loading={adding}
        onCancel={() => setAdjustItem(null)}
        onSubmit={submitAdd}
        itemId={adjustItem?.id}
        itemName={adjustItem?.name}
        itemUnit={adjustItem?.unit}
        reorderLevel={adjustItem?.reorderLevel}
        fallbackQty={
          scopedToBranch ? (adjustItem?.branchQuantity ?? 0) : 0
        }
      />

      <StockOutModal
        open={Boolean(outState)}
        onClose={() => setOutState(null)}
        itemId={outState?.itemId || null}
        itemName={outState?.itemName || null}
        itemUnit={outState?.itemUnit || null}
        reorderLevel={outState?.reorderLevel}
        hasProductCategory={Boolean(outState?.hasProductCategory)}
        fallbackQty={outState?.fallbackQty ?? 0}
      />
    </AppLayout>
  );
}
