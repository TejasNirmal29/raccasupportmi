import React from "react";
import {
  Form,
  Input,
  InputNumber,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Space,
} from "antd";
import { DeleteOutlined, HolderOutlined } from "@ant-design/icons";
import UomSelect from "@components/UomSelect";
import LineReorderButtons from "@components/LineReorderButtons";
import { uomFieldRules, DEFAULT_UOM } from "@constants/uom";
import { SKU_HSN_LINE_MAX } from "@views/SuperAdmin/Inventory/productUtils";
import { PO_LINE_LIMITS } from "../purchaseOrderUtils";

const { Text } = Typography;
const { TextArea } = Input;

export default function PoLineItemRow({
  field,
  serialNo,
  onRemove,
  canRemove,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  canDrag = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  showSkuHsn = false,
  showDiscount = false,
  gstEnabled = true,
  lineTotal,
  taxableTotal,
  ProductLinePicker,
  applyProductToPoLine,
}) {
  return (
    <Card
      size="small"
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragOver={canDrag ? onDragOver : undefined}
      onDragLeave={canDrag ? onDragLeave : undefined}
      onDrop={canDrag ? onDrop : undefined}
      onDragEnd={canDrag ? onDragEnd : undefined}
      style={{
        marginBottom: 12,
        borderRadius: 10,
        background: isDragOver ? "#e6f4ff" : "#fafafa",
        borderColor: isDragOver ? "#1677ff" : "#f0f0f0",
        opacity: isDragging ? 0.55 : 1,
        transition: "background-color 150ms ease, border-color 150ms ease",
      }}
      styles={{ body: { padding: 14 } }}
    >
      <Form.Item name={[field.name, "productId"]} hidden>
        <Input />
      </Form.Item>
      <Form.Item name={[field.name, "productLabel"]} hidden>
        <Input />
      </Form.Item>
      {!showSkuHsn && (
        <Form.Item name={[field.name, "hsnSac"]} hidden noStyle>
          <Input />
        </Form.Item>
      )}

      <Row
        justify="space-between"
        align="middle"
        style={{ marginBottom: 10 }}
        gutter={[8, 8]}
      >
        <Col>
          <Space size={8} align="center">
            {canDrag && (
              <HolderOutlined
                aria-label={`Drag line ${serialNo}`}
                style={{
                  cursor: "grab",
                  color: "#8c8c8c",
                  fontSize: 16,
                }}
              />
            )}
            <Text strong style={{ fontSize: 14 }}>
              #{serialNo}
            </Text>
          </Space>
        </Col>
        <Col>
          <Space size={4} wrap>
            <LineReorderButtons
              canMoveUp={canMoveUp}
              canMoveDown={canMoveDown}
              onMoveUp={onMoveUp}
              onMoveDown={onMoveDown}
            />
            {canRemove && (
              <Button
                type="text"
                htmlType="button"
                danger
                icon={<DeleteOutlined />}
                aria-label={`Remove line item ${serialNo}`}
                onClick={onRemove}
              />
            )}
          </Space>
        </Col>
      </Row>

      <Row gutter={[12, 8]} align="top">
        <Col xs={24}>
          <Form.Item label="Product" style={{ marginBottom: 8 }}>
            <ProductLinePicker
              fieldName={field.name}
              applyProduct={applyProductToPoLine}
            />
          </Form.Item>
        </Col>
        <Col xs={24}>
          <Form.Item
            name={[field.name, "description"]}
            label="Description"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Description is required",
              },
              {
                max: PO_LINE_LIMITS.description,
                message: `Max ${PO_LINE_LIMITS.description.toLocaleString()} characters`,
              },
            ]}
            style={{ marginBottom: 10 }}
          >
            <TextArea
              size="large"
              autoSize={{ minRows: 2, maxRows: 12 }}
              placeholder="Item / service description"
              maxLength={PO_LINE_LIMITS.description}
              showCount
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={[12, 8]} align="top">
        {showSkuHsn && (
          <Col xs={24} sm={12} md={6}>
            <Form.Item
              name={[field.name, "hsnSac"]}
              label="SKU / HSN"
              tooltip="Used for inventory receive when no product is linked"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: "Enter SKU / HSN",
                },
                { max: SKU_HSN_LINE_MAX },
              ]}
              style={{ marginBottom: 0 }}
            >
              <Input
                size="large"
                maxLength={SKU_HSN_LINE_MAX}
                placeholder="SKU / HSN"
              />
            </Form.Item>
          </Col>
        )}
        <Col xs={12} sm={6} md={showSkuHsn ? 3 : 4}>
          <Form.Item
            name={[field.name, "quantity"]}
            label="Qty"
            rules={[{ required: true, message: "Required" }]}
            style={{ marginBottom: 0 }}
          >
            <InputNumber size="large" min={0.01} style={{ width: "100%" }} />
          </Form.Item>
        </Col>
        <Col xs={12} sm={6} md={showSkuHsn ? 3 : 4}>
          <Form.Item
            name={[field.name, "uom"]}
            label="UOM"
            rules={uomFieldRules({ max: PO_LINE_LIMITS.uom })}
            style={{ marginBottom: 0 }}
          >
            <UomSelect size="large" placeholder={DEFAULT_UOM} />
          </Form.Item>
        </Col>
        <Col xs={12} sm={8} md={4}>
          <Form.Item
            name={[field.name, "unitPrice"]}
            label="Unit price"
            rules={[{ required: true, message: "Required" }]}
            style={{ marginBottom: 0 }}
          >
            <InputNumber size="large" min={0} style={{ width: "100%" }} />
          </Form.Item>
        </Col>
        {showDiscount && (
          <Col xs={12} sm={8} md={3}>
            <Form.Item
              name={[field.name, "discountPercent"]}
              label="Disc %"
              style={{ marginBottom: 0 }}
            >
              <InputNumber
                size="large"
                min={0}
                max={100}
                style={{ width: "100%" }}
              />
            </Form.Item>
          </Col>
        )}
        {gstEnabled && (
          <Col xs={12} sm={8} md={3}>
            <Form.Item
              name={[field.name, "gstRate"]}
              label="GST %"
              style={{ marginBottom: 0 }}
            >
              <InputNumber
                size="large"
                min={0}
                max={100}
                style={{ width: "100%" }}
              />
            </Form.Item>
          </Col>
        )}
      </Row>
      <div style={{ textAlign: "right", marginTop: 10 }}>
        <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
          Line total
        </Text>
        <Text strong>{gstEnabled ? taxableTotal : lineTotal}</Text>
        {gstEnabled && (
          <Text type="secondary" style={{ display: "block", fontSize: 11 }}>
            ex-GST · incl. GST est. {lineTotal}
          </Text>
        )}
      </div>
    </Card>
  );
}
