import React from "react";
import {
  Button,
  Card,
  Col,
  Input,
  InputNumber,
  Row,
  Select,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import UomSelect from "@components/UomSelect";

const { Text } = Typography;

const BRAND = "#701A40";
const BRAND_LIGHT = "rgba(112, 26, 64, 0.10)";

export default function CustomerPoLineRow({
  record,
  serialNo,
  isEdit,
  catalogProducts,
  catalogProductMap,
  selectedProductIds,
  searchingProducts,
  trimmedProductSearch,
  onProductSearch,
  onSelectProduct,
  onChangeDescription,
  onChangeOrderedQty,
  onChangeUom,
  onRemove,
}) {
  const dispatchedQty = Number(record.dispatchedQty) || 0;
  const draftReservedQty = Number(record.draftReservedQty) || 0;
  const totalReservedQty = dispatchedQty + draftReservedQty;
  const hasReservation = totalReservedQty > 0;
  const remainingQty = Math.max(
    0,
    (Number(record.orderedQty) || 0) - totalReservedQty,
  );

  const rowOptions = catalogProducts.map((p) => ({
    value: p.id,
    label: p.sku ? `${p.name} (${p.sku})` : p.name,
    disabled: selectedProductIds.has(p.id) && p.id !== record.productId,
  }));

  if (record.productId && !catalogProductMap.has(record.productId)) {
    const fallbackName =
      record.productName || record.description || record.productId;
    rowOptions.unshift({
      value: record.productId,
      label: record.sku ? `${fallbackName} (${record.sku})` : fallbackName,
    });
  }

  const snapshotParts = [
    record.sku ? `SKU: ${record.sku}` : null,
    record.hsnSac ? `HSN/SAC: ${record.hsnSac}` : null,
  ].filter(Boolean);

  const productSelectId = `po-line-${record.key}-product`;
  const descriptionId = `po-line-${record.key}-description`;
  const orderedQtyId = `po-line-${record.key}-ordered-qty`;
  const uomId = `po-line-${record.key}-uom`;

  return (
    <Card
      size="small"
      style={{
        marginBottom: 12,
        background: "#f8fafc",
        borderRadius: 8,
        border: "1px solid #e2e8f0",
      }}
      styles={{ body: { padding: "14px 14px 10px" } }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Text
            strong
            aria-label={`Line number ${serialNo}`}
            style={{
              flexShrink: 0,
              minWidth: 36,
              height: 28,
              padding: "0 8px",
              borderRadius: 8,
              background: BRAND_LIGHT,
              color: BRAND,
              fontSize: 13,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              letterSpacing: 0.2,
            }}
          >
            {serialNo}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Sr. No.
          </Text>
        </div>

        <Tooltip
          title={
            hasReservation
              ? "Cannot remove a line with dispatched quantity"
              : "Remove product line"
          }
        >
          <Button
            type="text"
            danger
            size="small"
            icon={<DeleteOutlined />}
            disabled={hasReservation}
            aria-label={`Remove line ${serialNo}`}
            onClick={() => onRemove(record.key)}
          />
        </Tooltip>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor={productSelectId}
          style={{
            display: "block",
            fontSize: 13,
            fontWeight: 500,
            marginBottom: 4,
          }}
        >
          Catalog Product
        </label>
        <Select
          id={productSelectId}
          size="large"
          showSearch
          filterOption={false}
          onSearch={onProductSearch}
          loading={searchingProducts}
          notFoundContent={
            trimmedProductSearch
              ? searchingProducts
                ? "Searching..."
                : "No matching products"
              : "Type to search products"
          }
          placeholder="Search catalog product by name or SKU"
          style={{ width: "100%" }}
          value={record.productId}
          disabled={hasReservation}
          options={rowOptions}
          onChange={(productId) => onSelectProduct(record.key, productId)}
        />
        {snapshotParts.length > 0 && (
          <Text
            type="secondary"
            style={{ display: "block", fontSize: 12, marginTop: 4 }}
          >
            {snapshotParts.join(" · ")}
          </Text>
        )}
      </div>

      <div style={{ marginBottom: 12 }}>
        <label
          htmlFor={descriptionId}
          style={{
            display: "block",
            fontSize: 13,
            fontWeight: 500,
            marginBottom: 4,
          }}
        >
          Description
        </label>
        <Input.TextArea
          id={descriptionId}
          rows={3}
          maxLength={10000}
          showCount
          value={record.description}
          placeholder="Line description"
          onChange={(e) => onChangeDescription(record.key, e.target.value)}
        />
      </div>

      <Row gutter={[12, 8]} align="top">
        <Col xs={12} sm={12} md={isEdit ? 6 : 12}>
          <label
            htmlFor={orderedQtyId}
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 500,
              marginBottom: 4,
            }}
          >
            Ordered Qty
          </label>
          <InputNumber
            id={orderedQtyId}
            size="large"
            min={Math.max(0.001, totalReservedQty)}
            step={1}
            style={{ width: "100%" }}
            value={record.orderedQty}
            onChange={(val) => onChangeOrderedQty(record.key, val)}
          />
        </Col>

        <Col xs={12} sm={12} md={isEdit ? 6 : 12}>
          <label
            htmlFor={uomId}
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 500,
              marginBottom: 4,
            }}
          >
            UOM
          </label>
          <UomSelect
            size="large"
            value={record.uom}
            disabled={hasReservation}
            onChange={(val) => onChangeUom(record.key, val ?? null)}
          />
        </Col>

        {isEdit && (
          <>
            <Col xs={8} sm={8} md={4}>
              <Text
                type="secondary"
                style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}
              >
                Dispatched
              </Text>
              <div style={{ height: 40, display: "flex", alignItems: "center" }}>
                <Text strong>{dispatchedQty}</Text>
              </div>
            </Col>
            <Col xs={8} sm={8} md={4}>
              <Text
                type="secondary"
                style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}
              >
                Draft Reserved
              </Text>
              <div style={{ height: 40, display: "flex", alignItems: "center" }}>
                <Text strong>{draftReservedQty}</Text>
              </div>
            </Col>
            <Col xs={8} sm={8} md={4}>
              <Text
                type="secondary"
                style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}
              >
                Remaining
              </Text>
              <div style={{ height: 40, display: "flex", alignItems: "center" }}>
                <Tag color={remainingQty > 0 ? "blue" : "green"} style={{ marginInlineEnd: 0 }}>
                  {remainingQty}
                </Tag>
              </div>
            </Col>
          </>
        )}
      </Row>
    </Card>
  );
}
