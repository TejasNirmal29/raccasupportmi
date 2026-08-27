import React, { useMemo, useState, useEffect } from "react";
import { Select, Tag, Typography, Flex, message } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useSelector } from "react-redux";
import {
  useSearchInventoryItemsQuery,
  useCreateInventoryItemMutation,
} from "@redux/api/inventoryApi";
import SearchSelectEmpty from "@components/SearchSelectEmpty";
import Helpers from "@helpers/common";

const { Text } = Typography;

function ProductOption({ product }) {
  if (!product) return null;
  const price =
    product.sellingPrice ?? product.unitPrice ?? product.purchasePrice;

  return (
    <div style={{ padding: "4px 2px" }}>
      <Flex align="center" gap={8} wrap="wrap">
        <Text strong ellipsis style={{ fontSize: 13, maxWidth: 280 }}>
          {product.name}
        </Text>
        {product.sku ? (
          <Tag style={{ margin: 0, fontSize: 10 }}>{product.sku}</Tag>
        ) : null}
        {product.trackInventory === false ? (
          <Tag color="orange" style={{ margin: 0, fontSize: 10 }}>
            Non-stock
          </Tag>
        ) : null}
      </Flex>
      <Flex gap={12} wrap="wrap" style={{ marginTop: 4 }}>
        {product.hsnSac ? (
          <Text type="secondary" style={{ fontSize: 11 }}>
            HSN {product.hsnSac}
          </Text>
        ) : null}
        {product.unit ? (
          <Text type="secondary" style={{ fontSize: 11 }}>
            {product.unit}
          </Text>
        ) : null}
        {price != null ? (
          <Text type="secondary" style={{ fontSize: 11 }}>
            ₹{Number(price).toLocaleString("en-IN")}
          </Text>
        ) : null}
        {product.productCategory?.name ? (
          <Text type="secondary" style={{ fontSize: 11 }}>
            {product.productCategory.name}
          </Text>
        ) : null}
      </Flex>
    </div>
  );
}

export default function ProductSearchSelect({
  value,
  onChange,
  onSelect,
  initialProduct = null,
  placeholder = "Type product name, SKU, or HSN (stock not required)…",
  size = "large",
  disabled = false,
  style,
  /** When true, empty search offers “Add …” into the product catalog. */
  allowCreate = false,
  /** When false and no match: hint that Description + save adds to catalog (quotes). */
  deferCatalogCreateOnSave = false,
  /** Optional defaults applied when creating from search (unit price, UOM, …). */
  createDefaults = null,
}) {
  const role = useSelector((s) => s.auth?.user?.role);
  const isTechnician = role === "TECHNICIAN";
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedQ] = useDebounce(searchTerm, 250);
  const [selectedProduct, setSelectedProduct] = useState(initialProduct);
  const [createItem, { isLoading: creating }] =
    useCreateInventoryItemMutation();

  const shouldQuery = debouncedQ.trim().length >= 1;

  const { data: searchRes, isFetching } = useSearchInventoryItemsQuery(
    { q: debouncedQ.trim(), limit: 15 },
    { skip: !shouldQuery },
  );

  const products = useMemo(() => {
    const data = searchRes?.data;
    return Array.isArray(data) ? data : [];
  }, [searchRes?.data]);

  useEffect(() => {
    if (!value) {
      setSelectedProduct(null);
      return;
    }
    if (initialProduct?.id === value) {
      setSelectedProduct(initialProduct);
      return;
    }
    const fromSearch = products.find((p) => p.id === value);
    if (fromSearch) setSelectedProduct(fromSearch);
  }, [value, initialProduct, products]);

  const productLabel = (p) => {
    if (!p) return undefined;
    const sku = p.sku?.trim();
    return sku ? `${p.name} (${sku})` : p.name;
  };

  const options = useMemo(() => {
    const byId = new Map();
    if (selectedProduct?.id) {
      byId.set(selectedProduct.id, {
        value: selectedProduct.id,
        label: productLabel(selectedProduct),
        product: selectedProduct,
      });
    }
    for (const p of products) {
      byId.set(p.id, {
        value: p.id,
        label: productLabel(p),
        product: p,
      });
    }
    return Array.from(byId.values());
  }, [products, selectedProduct]);

  const handleChange = (id, opt) => {
    if (!id) {
      setSearchTerm("");
      setSelectedProduct(null);
      onChange?.(undefined);
      onSelect?.(undefined, null);
      return;
    }
    onChange?.(id);
    const next =
      opt?.product ??
      products.find((p) => p.id === id) ??
      selectedProduct ??
      null;
    setSelectedProduct(next);
    onSelect?.(id, next);
  };

  const handleCreateFromSearch = async () => {
    const name = searchTerm.trim().slice(0, 200);
    if (!name || disabled || creating) return;

    try {
      const defaults = createDefaults || {};
      const res = await createItem({
        name,
        ...(defaults.unit ? { unit: defaults.unit } : {}),
        ...(defaults.unitPrice != null
          ? { unitPrice: Number(defaults.unitPrice) }
          : {}),
        ...(defaults.hsnSac ? { hsnSac: defaults.hsnSac } : {}),
        ...(defaults.defaultGstRate != null
          ? { defaultGstRate: Number(defaults.defaultGstRate) }
          : {}),
        // Always catalog-only — never enable stock / serial inventory
        trackInventory: false,
        requireSerialNumbers: false,
        reorderLevel: null,
      }).unwrap();
      const product = res?.data ?? res;
      if (!product?.id) {
        throw new Error("Product was created but no id was returned");
      }
      setSearchTerm("");
      setSelectedProduct(product);
      onChange?.(product.id);
      onSelect?.(product.id, product);
      message.success(
        `Added “${product.name}” to Products (inventory off)`,
      );
    } catch (err) {
      const status = err?.status ?? err?.originalStatus;
      if (status === 403 || status === 401) {
        // Use as line description. Non-technicians: quote save may auto-create
        // a non-stock catalog product; technicians never create catalog items.
        onSelect?.(undefined, {
          id: null,
          name,
          __pendingCatalogCreate: true,
        });
        message.info(
          isTechnician
            ? `“${name}” will be used as the line description (technicians cannot add catalog products)`
            : `“${name}” will be added to the product list when you save this quote`,
        );
        return;
      }
      message.error(
        Helpers.errorHandler?.(err) || "Could not add product to the list",
      );
    }
  };

  return (
    <Select
      showSearch
      allowClear
      filterOption={false}
      defaultActiveFirstOption
      autoClearSearchValue
      value={value}
      size={size}
      disabled={disabled || creating}
      style={style}
      suffixIcon={<SearchOutlined style={{ color: "#9ca3af" }} />}
      placeholder={placeholder}
      notFoundContent={
        <SearchSelectEmpty
          loading={isFetching || creating}
          query={searchTerm}
          hint={
            deferCatalogCreateOnSave
              ? "Search the catalog, or enter a new name in Description below"
              : "Type a name, SKU, or HSN — includes non-stock catalog items"
          }
          emptyLabel={
            deferCatalogCreateOnSave && searchTerm.trim()
              ? `No products match “${searchTerm.trim()}”. Enter the name in Description below — it will be added to Products when you save.`
              : searchTerm.trim()
                ? `No products match “${searchTerm.trim()}”`
                : undefined
          }
          onCreate={
            allowCreate && !disabled && searchTerm.trim()
              ? handleCreateFromSearch
              : undefined
          }
          createLabel={
            searchTerm.trim()
              ? `Add “${searchTerm.trim()}” to product list`
              : "Add new product"
          }
        />
      }
      options={options}
      optionRender={(opt) => (
        <ProductOption product={opt.data?.product} />
      )}
      optionLabelProp="label"
      onSearch={setSearchTerm}
      onChange={handleChange}
      loading={isFetching || creating}
      dropdownStyle={{ padding: "4px 0" }}
      listHeight={320}
      popupMatchSelectWidth
    />
  );
}
