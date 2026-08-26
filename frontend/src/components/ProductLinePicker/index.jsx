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
 * listName defaults to "lineItems".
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

  return (
    <Space.Compact style={{ width: "100%" }}>
      <ProductSearchSelect
        value={productId || undefined}
        onChange={(id) => {
          if (!id) clearProductLink(form, fieldName);
        }}
        onSelect={(_id, product) => {
          if (!product) {
            clearProductLink(form, fieldName);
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
          onClick={() => clearProductLink(form, fieldName)}
        >
          Clear
        </Button>
      ) : null}
    </Space.Compact>
  );
}
