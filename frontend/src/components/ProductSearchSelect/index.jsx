import React, { useMemo, useState, useEffect } from "react";
import { Select, Tag, Typography, Flex, Spin } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useSearchInventoryItemsQuery, useGetInventoryItemQuery } from "@redux/api/inventoryApi";

const { Text } = Typography;

function ProductOption({ product, query }) {
  if (!product) return null;
  const price =
    product.sellingPrice ?? product.unitPrice ?? product.purchasePrice;

  return (
    <div style={{ padding: "6px 2px" }}>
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
            HSN: {product.hsnSac}
          </Text>
        ) : null}
        {product.unit ? (
          <Text type="secondary" style={{ fontSize: 11 }}>
            UOM: {product.unit}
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
      {query && product.description ? (
        <Text
          type="secondary"
          ellipsis
          style={{ fontSize: 11, display: "block", marginTop: 2 }}
        >
          {product.description}
        </Text>
      ) : null}
    </div>
  );
}

export default function ProductSearchSelect({
  value,
  onChange,
  onSelect,
  initialProduct = null,
  placeholder = "Search products by name, SKU or HSN…",
  size = "large",
  disabled = false,
  style,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedQ] = useDebounce(searchTerm, 400);
  const [selectedProduct, setSelectedProduct] = useState(initialProduct);

  const shouldQuery = debouncedQ.trim().length >= 1;

  const seedProduct =
    initialProduct?.id && initialProduct.id === value ? initialProduct : null;

  const { data: lookupRes } = useGetInventoryItemQuery(
    { id: value },
    { skip: !value || Boolean(seedProduct) },
  );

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
    if (seedProduct) {
      setSelectedProduct(seedProduct);
      return;
    }
    const lookedUp = lookupRes?.data;
    if (lookedUp?.id === value) {
      setSelectedProduct(lookedUp);
    }
  }, [value, seedProduct, lookupRes?.data]);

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

  return (
    <Select
      showSearch
      allowClear
      filterOption={false}
      value={value}
      size={size}
      disabled={disabled}
      style={style}
      placeholder={
        <span style={{ color: "#9ca3af" }}>
          <SearchOutlined style={{ marginRight: 6 }} />
          {placeholder}
        </span>
      }
      notFoundContent={
        isFetching ? (
          <Flex justify="center" style={{ padding: 16 }}>
            <Spin size="small" />
          </Flex>
        ) : !searchTerm.trim() ? (
          <div style={{ padding: "12px 16px", color: "#9ca3af", fontSize: 13 }}>
            Type to search the product catalog
          </div>
        ) : (
          <div style={{ padding: "12px 16px", color: "#9ca3af", fontSize: 13 }}>
            No products found for "{searchTerm}"
          </div>
        )
      }
      options={options}
      optionRender={(opt) => (
        <ProductOption product={opt.data?.product} query={searchTerm} />
      )}
      optionLabelProp="label"
      onSearch={setSearchTerm}
      onChange={handleChange}
      loading={isFetching}
      dropdownStyle={{ padding: "4px 0" }}
      listHeight={320}
    />
  );
}
