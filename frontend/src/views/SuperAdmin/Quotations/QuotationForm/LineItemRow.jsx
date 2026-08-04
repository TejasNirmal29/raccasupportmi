import React, { useMemo } from "react";
import { Form, Input, InputNumber, Button, Card, Row, Col, Typography } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import {
  computeLinePreview,
  formatQuotationCurrency,
  LINE_ITEM_LIMITS,
} from "../quotationUtils";
import { Q } from "../design/tokens";

const { Text } = Typography;

export default function LineItemRow({
  name,
  restField,
  showLabels,
  onRemove,
  canRemove,
  defaultUom,
  defaultWarrantyMonths,
  gstEnabled = true,
}) {
  const qty = Form.useWatch(["lineItems", name, "quantity"]);
  const unitPrice = Form.useWatch(["lineItems", name, "unitPrice"]);
  const discountPercent = Form.useWatch(["lineItems", name, "discountPercent"]);
  const gstRate = Form.useWatch(["lineItems", name, "gstRate"]);

  const preview = useMemo(
    () =>
      computeLinePreview(
        {
          quantity: qty,
          unitPrice,
          discountPercent,
          gstRate,
        },
        gstEnabled,
      ),
    [qty, unitPrice, discountPercent, gstRate, gstEnabled],
  );

  const fieldLabel = (text) => (showLabels ? text : undefined);

  return (
    <Card
      size="small"
      style={{
        marginBottom: 12,
        background: Q.bg,
        borderRadius: Q.radiusSm,
        border: `1px solid ${Q.border}`,
      }}
      styles={{ body: { padding: "14px 14px 10px" } }}
    >
      <Row gutter={[12, 8]} align="top">
        <Col xs={24} lg={8}>
          <Form.Item
            {...restField}
            name={[name, "product"]}
            label={fieldLabel("Product")}
            rules={[
              { required: true, message: "Enter a product name" },
              { max: LINE_ITEM_LIMITS.product },
            ]}
          >
            <Input
              size="large"
              placeholder="Dell Pro Max 18 Plus (MB18250) XCTO Base"
              maxLength={LINE_ITEM_LIMITS.product}
              showCount
            />
          </Form.Item>
        </Col>
        <Col xs={24} lg={16}>
          <Form.Item
            {...restField}
            name={[name, "specifications"]}
            label={fieldLabel("Description")}
            extra={
              showLabels
                ? "Paste processor, memory, service lines from supplier quote"
                : undefined
            }
            rules={[{ max: LINE_ITEM_LIMITS.description }]}
          >
            <Input.TextArea
              rows={3}
              placeholder={`Processor: Intel Core Ultra 9 285HX\nMemory: 64GB DDR5\nGraphics: NVIDIA RTX PRO 3000`}
              maxLength={LINE_ITEM_LIMITS.description}
              showCount
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={[12, 8]} align="top">
        <Col xs={12} md={8} lg={4}>
          <Form.Item
            {...restField}
            name={[name, "sku"]}
            label={fieldLabel("SKU")}
            rules={[{ max: LINE_ITEM_LIMITS.sku }]}
          >
            <Input size="large" placeholder="210-BRXJ" maxLength={LINE_ITEM_LIMITS.sku} />
          </Form.Item>
        </Col>
        <Col xs={12} md={4} lg={3}>
          <Form.Item
            {...restField}
            name={[name, "uom"]}
            label={fieldLabel("UOM")}
            rules={[{ max: LINE_ITEM_LIMITS.uom }]}
          >
            <Input
              size="large"
              placeholder={defaultUom || "Nos."}
              maxLength={LINE_ITEM_LIMITS.uom}
            />
          </Form.Item>
        </Col>
        <Col xs={12} md={8} lg={4}>
          <Form.Item
            {...restField}
            name={[name, "hsnSac"]}
            label={fieldLabel("HSN/SAC")}
            rules={[{ max: LINE_ITEM_LIMITS.hsnSac }]}
          >
            <Input size="large" placeholder="84713010" maxLength={LINE_ITEM_LIMITS.hsnSac} />
          </Form.Item>
        </Col>
        <Col xs={8} md={4} lg={3}>
          <Form.Item
            {...restField}
            name={[name, "quantity"]}
            label={fieldLabel("Qty")}
            rules={[{ required: true, message: "Enter quantity" }]}
          >
            <InputNumber min={0.01} step={1} size="large" style={{ width: "100%" }} />
          </Form.Item>
        </Col>
        <Col xs={8} md={4} lg={4}>
          <Form.Item
            {...restField}
            name={[name, "unitPrice"]}
            label={fieldLabel("Unit price")}
            rules={[{ required: true, message: "Enter unit price" }]}
          >
            <InputNumber
              min={0}
              step={100}
              size="large"
              style={{ width: "100%" }}
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
              parser={(v) => v?.replace(/,/g, "") ?? ""}
            />
          </Form.Item>
        </Col>
        <Col xs={8} md={4} lg={3}>
          <Form.Item
            {...restField}
            name={[name, "discountPercent"]}
            label={fieldLabel("Disc %")}
          >
            <InputNumber min={0} max={100} size="large" style={{ width: "100%" }} />
          </Form.Item>
        </Col>
        {gstEnabled ? (
          <Col xs={8} md={4} lg={3}>
            <Form.Item
              {...restField}
              name={[name, "gstRate"]}
              label={fieldLabel("GST %")}
              rules={[{ required: true, message: "Enter GST %" }]}
            >
              <InputNumber min={0} max={100} size="large" style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        ) : null}
      </Row>

      <Row gutter={[12, 8]} align="middle">
        <Col xs={12} md={8} lg={4}>
          <Form.Item
            {...restField}
            name={[name, "warrantyMonths"]}
            label={fieldLabel("Warranty (mo)")}
            tooltip="Shown on the quote PDF for this product"
          >
            <InputNumber
              min={1}
              max={120}
              size="large"
              style={{ width: "100%" }}
              placeholder={defaultWarrantyMonths ? String(defaultWarrantyMonths) : "12"}
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={16} lg={12}>
          <Form.Item
            {...restField}
            name={[name, "warrantyNotes"]}
            label={fieldLabel("Warranty notes")}
            rules={[{ max: LINE_ITEM_LIMITS.warrantyNotes }]}
          >
            <Input
              size="large"
              placeholder="e.g. Onsite parts & labour"
              maxLength={LINE_ITEM_LIMITS.warrantyNotes}
            />
          </Form.Item>
        </Col>
        <Col xs={24} lg={8}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 10,
              minHeight: showLabels ? 56 : 40,
            }}
          >
            <div style={{ textAlign: "right" }}>
              {showLabels && (
                <Text type="secondary" style={{ fontSize: 12, display: "block" }}>
                  Line total
                </Text>
              )}
              <div style={{ fontWeight: 600, fontSize: 15, color: Q.text }}>
                {formatQuotationCurrency(
                  gstEnabled ? preview.taxable : preview.lineTotal,
                )}
              </div>
              {gstEnabled ? (
                <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                  ex-GST · incl. GST est. {formatQuotationCurrency(preview.lineTotal)}
                </Text>
              ) : (
                <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                  Line amount
                </Text>
              )}
            </div>
            {canRemove && (
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                onClick={onRemove}
                aria-label="Remove line item"
              />
            )}
          </div>
        </Col>
      </Row>
    </Card>
  );
}

export const EMPTY_LINE_ITEM = {
  lineType: "PRODUCT",
  product: "",
  specifications: "",
  sku: "",
  uom: "",
  hsnSac: "",
  quantity: 1,
  unitPrice: 0,
  discountPercent: 0,
  gstRate: 18,
  warrantyMonths: null,
  warrantyNotes: "",
};
