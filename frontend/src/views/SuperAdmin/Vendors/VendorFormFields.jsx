// Shared vendor form fields for Create + Edit
import React from "react";
import { Button, Col, Flex, Form, Input, Row, Space, Switch, Typography } from "antd";
import { MinusCircleOutlined, PlusCircleOutlined } from "@ant-design/icons";

const { Text } = Typography;
const BRAND = "#0f766e";

function LabelListField({
  name,
  label,
  placeholder,
  addLabel,
}) {
  return (
    <Form.List
      name={name}
      rules={[
        {
          validator: async (_, values) => {
            const filled = (values || [])
              .map((v) => String(v ?? "").trim())
              .filter(Boolean);
            if (!filled.length) {
              return Promise.reject(
                new Error(`Add at least one ${label.toLowerCase()}`),
              );
            }
            return Promise.resolve();
          },
        },
      ]}
    >
      {(fields, { add, remove }, { errors }) => (
        <div style={{ marginBottom: 8 }}>
          <Text strong style={{ display: "block", marginBottom: 8 }}>
            {label} <Text type="danger">*</Text>
          </Text>
          <Space direction="vertical" style={{ width: "100%" }} size={10}>
            {fields.map((field, index) => (
              <Flex key={field.key} gap={8} align="center">
                <Form.Item
                  {...field}
                  validateTrigger={["onChange", "onBlur"]}
                  rules={[
                    {
                      validator: async (_, value) => {
                        const text = String(value ?? "").trim();
                        if (!text && fields.length === 1) {
                          return Promise.reject(
                            new Error(`Enter a ${label.toLowerCase().slice(0, -1)}`),
                          );
                        }
                        if (text.length > 120) {
                          return Promise.reject(
                            new Error("Max 120 characters"),
                          );
                        }
                        return Promise.resolve();
                      },
                    },
                  ]}
                  style={{ flex: 1, marginBottom: 0 }}
                >
                  <Input
                    size="large"
                    placeholder={placeholder}
                    maxLength={120}
                    onPressEnter={(e) => {
                      e.preventDefault();
                      if (index === fields.length - 1) add("");
                    }}
                  />
                </Form.Item>
                {index === fields.length - 1 ? (
                  <Button
                    type="text"
                    shape="circle"
                    aria-label={addLabel}
                    icon={
                      <PlusCircleOutlined
                        style={{ fontSize: 22, color: BRAND }}
                      />
                    }
                    onClick={() => add("")}
                  />
                ) : (
                  <Button
                    type="text"
                    shape="circle"
                    danger
                    aria-label={`Remove ${label.toLowerCase().slice(0, -1)}`}
                    icon={<MinusCircleOutlined style={{ fontSize: 20 }} />}
                    onClick={() => remove(field.name)}
                  />
                )}
              </Flex>
            ))}
          </Space>
          <Form.ErrorList errors={errors} />
          <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
            Press (+) to add another {label.toLowerCase().slice(0, -1)}.
          </Text>
        </div>
      )}
    </Form.List>
  );
}

export default function VendorFormFields({ showActiveToggle = false }) {
  return (
    <>
      <Row gutter={16}>
        <Col xs={24}>
          <Form.Item
            name="name"
            label="Vendor name"
            required
            rules={[{ required: true, message: "Vendor name is required" }]}
          >
            <Input
              size="large"
              placeholder="e.g. ABC Distributors"
              maxLength={200}
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col xs={24} md={8}>
          <Form.Item name="contactName" label="Contact person">
            <Input size="large" placeholder="Full name" maxLength={120} />
          </Form.Item>
        </Col>
        <Col xs={24} md={8}>
          <Form.Item name="phone" label="Phone">
            <Input size="large" placeholder="Phone number" maxLength={30} />
          </Form.Item>
        </Col>
        <Col xs={24} md={8}>
          <Form.Item
            name="email"
            label="Email"
            rules={[{ type: "email", message: "Enter a valid email" }]}
          >
            <Input
              size="large"
              placeholder="vendor@example.com"
              maxLength={120}
            />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item name="gstNumber" label="GST number">
        <Input
          size="large"
          placeholder="15-character GSTIN"
          maxLength={20}
        />
      </Form.Item>

      <Form.Item name="address" label="Address">
        <Input.TextArea
          rows={3}
          placeholder="Building, street, area"
          maxLength={500}
        />
      </Form.Item>

      <Row gutter={16}>
        <Col xs={24} md={8}>
          <Form.Item name="city" label="City">
            <Input size="large" placeholder="City" maxLength={100} />
          </Form.Item>
        </Col>
        <Col xs={24} md={8}>
          <Form.Item name="state" label="State">
            <Input size="large" placeholder="State" maxLength={100} />
          </Form.Item>
        </Col>
        <Col xs={24} md={8}>
          <Form.Item name="pincode" label="PIN code">
            <Input size="large" placeholder="PIN" maxLength={12} />
          </Form.Item>
        </Col>
      </Row>

      <LabelListField
        name="services"
        label="Services"
        placeholder="e.g. Installation, AMC, Repair"
        addLabel="Add service"
      />

      <LabelListField
        name="brands"
        label="Brands"
        placeholder="e.g. Samsung, LG, Voltas"
        addLabel="Add brand"
      />

      {showActiveToggle && (
        <Form.Item
          name="isActive"
          label="Active"
          valuePropName="checked"
          extra="Inactive vendors stay in history but cannot be selected on new POs"
        >
          <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
        </Form.Item>
      )}
    </>
  );
}

function normalizeLabelList(values) {
  const out = [];
  const seen = new Set();
  for (const item of values || []) {
    const text = String(item ?? "").trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

export function vendorPayloadFromValues(values) {
  return {
    name: values.name?.trim(),
    contactName: values.contactName?.trim() || null,
    phone: values.phone?.trim() || null,
    email: values.email?.trim() || null,
    gstNumber: values.gstNumber?.trim() || null,
    address: values.address?.trim() || null,
    city: values.city?.trim() || null,
    state: values.state?.trim() || null,
    pincode: values.pincode?.trim() || null,
    services: normalizeLabelList(values.services),
    brands: normalizeLabelList(values.brands),
    ...(values.isActive !== undefined ? { isActive: Boolean(values.isActive) } : {}),
  };
}

/** Map API vendor → form list fields (always at least one row). */
export function vendorFormValuesFromApi(vendor) {
  const toList = (arr) =>
    Array.isArray(arr) && arr.length ? arr : [""];
  return {
    name: vendor.name,
    contactName: vendor.contactName,
    phone: vendor.phone,
    email: vendor.email,
    gstNumber: vendor.gstNumber,
    address: vendor.address,
    city: vendor.city,
    state: vendor.state,
    pincode: vendor.pincode,
    services: toList(vendor.services),
    brands: toList(vendor.brands),
    isActive: vendor.isActive !== false,
  };
}
