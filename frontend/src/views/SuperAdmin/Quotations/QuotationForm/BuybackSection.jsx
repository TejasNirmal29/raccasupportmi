import React from "react";
import { Button, Card, Col, Divider, Flex, Input, InputNumber, Row, Typography } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import ProductSearchSelect from "@components/ProductSearchSelect";
import { formatQuotationCurrency } from "../quotationUtils";
import { Q } from "../design/tokens";

const { Text } = Typography;

const FIELD_LABEL_STYLE = {
  display: "block",
  marginBottom: 6,
  fontSize: 13,
  color: "rgba(0, 0, 0, 0.88)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

export function createEmptyBuybackItem() {
  return {
    productId: null,
    productName: "",
    sku: "",
    quantity: 1,
    totalCost: 0,
    remarks: "",
  };
}

export default function BuybackSection({
  buybacks = [],
  onChange,
  products = [],
  disabled = false,
}) {
  const handleRemove = (index) => {
    onChange(buybacks.filter((_, i) => i !== index));
  };

  const handleFieldChange = (index, field, value) => {
    const next = [...buybacks];
    next[index] = { ...next[index], [field]: value };
    onChange(next);
  };

  const handleProductSelect = (index, productId, prod) => {
    const resolvedProd = prod || products.find((p) => p.id === productId);
    const next = [...buybacks];
    next[index] = {
      ...next[index],
      productId: productId || null,
      productName: resolvedProd ? resolvedProd.name : next[index].productName,
      sku: resolvedProd ? resolvedProd.sku || "" : next[index].sku,
    };
    onChange(next);
  };

  const totalCredit = buybacks.reduce((sum, b) => sum + Math.abs(Number(b.totalCost) || 0), 0);

  if (buybacks.length === 0) {
    return null;
  }

  return (
    <div style={{ marginTop: 12 }}>
      <Divider style={{ margin: "12px 0" }} />
      <Flex justify="space-between" align="center" wrap="wrap" gap={8} style={{ marginBottom: 10 }}>
        <Text strong>Product Buyback / Exchange Credit</Text>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Total Credit:{" "}
          <Text strong style={{ color: "#059669" }}>
            {formatQuotationCurrency(totalCredit)}
          </Text>
        </Text>
      </Flex>
      <div>
        {buybacks.map((item, idx) => (
          <Card
            key={idx}
            size="small"
            style={{
              marginBottom: 12,
              background: Q.bg,
              borderRadius: Q.radiusSm,
              border: `1px solid ${Q.border}`,
              boxShadow: "none",
              minWidth: 0,
              width: "100%",
              overflow: "hidden",
            }}
            styles={{ body: { padding: "14px 14px 10px" } }}
          >
            <Flex
              justify="space-between"
              align="center"
              gap={10}
              style={{ marginBottom: 10 }}
            >
              <Flex align="center" gap={10} style={{ minWidth: 0 }}>
                <Text
                  strong
                  aria-label={`Buyback item ${idx + 1}`}
                  style={{
                    flexShrink: 0,
                    minWidth: 36,
                    height: 28,
                    padding: "0 8px",
                    borderRadius: 8,
                    background: Q.brandLight,
                    color: Q.brand,
                    fontSize: 13,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    letterSpacing: 0.2,
                  }}
                >
                  {idx + 1}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Buyback Item
                </Text>
              </Flex>
              {!disabled && (
                <Button
                  type="text"
                  htmlType="button"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => handleRemove(idx)}
                  aria-label={`Remove buyback item ${idx + 1}`}
                />
              )}
            </Flex>

            <div style={{ marginBottom: 10, minWidth: 0 }}>
              <label style={FIELD_LABEL_STYLE}>Catalog Product (Optional)</label>
              <ProductSearchSelect
                allowClear
                disabled={disabled}
                placeholder="Select catalog product or enter custom"
                value={item.productId || undefined}
                displayLabel={
                  item.productId && item.productName
                    ? item.sku
                      ? `${item.productName} (${item.sku})`
                      : item.productName
                    : null
                }
                onChange={(val) => {
                  if (!val) handleProductSelect(idx, null, null);
                }}
                onSelect={(val, prod) => handleProductSelect(idx, val, prod)}
                style={{ width: "100%", maxWidth: "100%" }}
              />
            </div>

            <div style={{ marginBottom: 10, minWidth: 0 }}>
              <label style={FIELD_LABEL_STYLE}>Old Product Name *</label>
              <Input
                size="large"
                disabled={disabled}
                placeholder="e.g. Dell Latitude 5420"
                value={item.productName}
                onChange={(e) => handleFieldChange(idx, "productName", e.target.value)}
                style={{ width: "100%", minWidth: 0 }}
              />
            </div>

            <Row gutter={[12, 8]} align="top">
              <Col xs={12} sm={12} md={6} lg={5} style={{ minWidth: 0 }}>
                <label style={FIELD_LABEL_STYLE}>SKU</label>
                <Input
                  size="large"
                  disabled={disabled}
                  placeholder="Optional SKU"
                  value={item.sku || ""}
                  onChange={(e) => handleFieldChange(idx, "sku", e.target.value)}
                  style={{ width: "100%", minWidth: 0 }}
                />
              </Col>
              <Col xs={12} sm={12} md={4} lg={4} style={{ minWidth: 0 }}>
                <label style={FIELD_LABEL_STYLE}>Qty (info)</label>
                <InputNumber
                  size="large"
                  disabled={disabled}
                  min={0.001}
                  step={1}
                  value={item.quantity ?? 1}
                  onChange={(val) => handleFieldChange(idx, "quantity", val ?? 1)}
                  style={{ width: "100%" }}
                />
              </Col>
              <Col xs={24} sm={12} md={6} lg={5} style={{ minWidth: 0 }}>
                <label style={FIELD_LABEL_STYLE}>Total Credit (₹) *</label>
                <InputNumber
                  size="large"
                  disabled={disabled}
                  precision={2}
                  value={item.totalCost ?? 0}
                  onChange={(val) => handleFieldChange(idx, "totalCost", val ?? 0)}
                  style={{ width: "100%" }}
                />
                <Text type="secondary" style={{ fontSize: 11, display: "block", marginTop: 4 }}>
                  Positive or negative values both deduct as credit.
                </Text>
              </Col>
              <Col xs={24} sm={12} md={8} lg={10} style={{ minWidth: 0 }}>
                <label style={FIELD_LABEL_STYLE}>Remarks</label>
                <Input
                  size="large"
                  disabled={disabled}
                  placeholder="Optional remarks"
                  value={item.remarks || ""}
                  onChange={(e) => handleFieldChange(idx, "remarks", e.target.value)}
                  style={{ width: "100%", minWidth: 0 }}
                />
              </Col>
            </Row>
          </Card>
        ))}
      </div>
    </div>
  );
}
