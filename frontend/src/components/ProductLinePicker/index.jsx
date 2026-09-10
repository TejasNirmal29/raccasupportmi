import React from "react";
import { Form, Button, Space } from "antd";
import { CloseCircleOutlined } from "@ant-design/icons";
import ProductSearchSelect from "@components/ProductSearchSelect";
import {
  clearProductLink,
  patchLineItem,
} from "@views/SuperAdmin/Inventory/productUtils";

/**
 * Reactive product picker for Form.List line rows (Quote/PE/PO).
 * Uses form `productLabel` so native Form.List move() keeps the Select in sync
 * without remounting rows.
 */
export default function ProductLinePicker({
  listName = "lineItems",
  fieldName,
  applyProduct,
  placeholder = "Type product name, SKU, or HSN (optional)",
  showClear = true,
}) {
  const form = Form.useFormInstance();
  const productId = Form.useWatch([listName, fieldName, "productId"]);
  const productLabel = Form.useWatch([listName, fieldName, "productLabel"]);

  const clear = () => clearProductLink(form, fieldName);

  return (
    <Space.Compact style={{ width: "100%" }}>
      <ProductSearchSelect
        key={`${productId || "none"}::${productLabel || ""}`}
        value={productId || undefined}
        displayLabel={productLabel || null}
        onChange={(id) => {
          if (!id) clear();
        }}
        onSelect={(_id, product) => {
          if (!product) {
            clear();
            return;
          }
          patchLineItem(form, fieldName, applyProduct(product));
        }}
        placeholder={placeholder}
        style={{ flex: 1 }}
      />
      {showClear && productId ? (
        <Button
          htmlType="button"
          icon={<CloseCircleOutlined />}
          onClick={clear}
        >
          Clear
        </Button>
      ) : null}
    </Space.Compact>
  );
}
