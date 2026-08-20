// Shared vendor form fields for Create + Edit
import React from "react";
import { Button, Col, Flex, Form, Input, Row, Space, Switch, Typography } from "antd";
import {
  MinusCircleOutlined,
  PlusCircleOutlined,
  ShopOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  IdcardOutlined,
  AppstoreOutlined,
} from "@ant-design/icons";

const { Text } = Typography;
const BRAND = "#0f766e";

const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const GSTIN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PINCODE = /^\d{6}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const digitsOnly = (value, max) =>
  String(value ?? "")
    .replace(/\D/g, "")
    .slice(0, max);

const normalizeMobile = (value) => {
  let digits = digitsOnly(value, 12);
  if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return digits.slice(0, 10);
};

function Section({ icon, title, hint, children }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <Flex align="baseline" gap={8} style={{ marginBottom: 14 }}>
        <span style={{ color: BRAND, fontSize: 16, lineHeight: 1 }}>{icon}</span>
        <Text strong style={{ fontSize: 15 }}>
          {title}
        </Text>
        {hint ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {hint}
          </Text>
        ) : null}
      </Flex>
      {children}
    </div>
  );
}

function LabelListField({ name, label, placeholder, addLabel }) {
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
                            new Error(
                              `Enter a ${label.toLowerCase().slice(0, -1)}`,
                            ),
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
          <Text
            type="secondary"
            style={{ fontSize: 12, display: "block", marginTop: 6 }}
          >
            Press (+) to add another {label.toLowerCase().slice(0, -1)}.
          </Text>
        </div>
      )}
    </Form.List>
  );
}

const requiredMobileRules = [
  { required: true, whitespace: true, message: "Primary contact number is required" },
  {
    pattern: INDIAN_MOBILE,
    message: "Enter a valid 10-digit Indian mobile number",
  },
];

const optionalMobileRules = (primaryName) => [
  ({ getFieldValue }) => ({
    validator(_, value) {
      const text = String(value ?? "").trim();
      if (!text) return Promise.resolve();
      if (!INDIAN_MOBILE.test(text)) {
        return Promise.reject(
          new Error("Enter a valid 10-digit Indian mobile number"),
        );
      }
      if (text === String(getFieldValue(primaryName) ?? "").trim()) {
        return Promise.reject(
          new Error("Secondary number must be different from primary"),
        );
      }
      return Promise.resolve();
    },
  }),
];

const optionalPrimaryMobileRules = [
  ({ getFieldValue: _getFieldValue }) => ({
    validator(_, value) {
      const text = String(value ?? "").trim();
      if (!text) return Promise.resolve();
      if (!INDIAN_MOBILE.test(text)) {
        return Promise.reject(
          new Error("Enter a valid 10-digit Indian mobile number"),
        );
      }
      return Promise.resolve();
    },
  }),
];

const optionalPrimaryEmailRules = [
  ({ getFieldValue: _getFieldValue }) => ({
    validator(_, value) {
      const text = String(value ?? "").trim();
      if (!text) return Promise.resolve();
      if (!EMAIL.test(text)) {
        return Promise.reject(new Error("Enter a valid email address"));
      }
      return Promise.resolve();
    },
  }),
];

const requiredEmailRules = [
  { required: true, whitespace: true, message: "Primary email is required" },
  { type: "email", message: "Enter a valid email address" },
];

const optionalEmailRules = (primaryName) => [
  ({ getFieldValue }) => ({
    validator(_, value) {
      const text = String(value ?? "").trim();
      if (!text) return Promise.resolve();
      if (!EMAIL.test(text)) {
        return Promise.reject(new Error("Enter a valid email address"));
      }
      const primary = String(getFieldValue(primaryName) ?? "")
        .trim()
        .toLowerCase();
      if (text.toLowerCase() === primary) {
        return Promise.reject(
          new Error("Secondary email must be different from primary"),
        );
      }
      return Promise.resolve();
    },
  }),
];

export default function VendorFormFields({
  showActiveToggle = false,
  requirePrimaryContact = true,
}) {
  const form = Form.useFormInstance();

  return (
    <>
      <Section icon={<ShopOutlined />} title="Vendor details">
        <Form.Item
          name="name"
          label="Vendor name"
          rules={[
            { required: true, whitespace: true, message: "Vendor name is required" },
            { min: 2, message: "Enter at least 2 characters" },
            { max: 200, message: "Max 200 characters" },
          ]}
        >
          <Input
            size="large"
            placeholder="e.g. ABC Distributors"
            maxLength={200}
            autoComplete="organization"
          />
        </Form.Item>

        <Form.Item
          name="contactName"
          label="Contact person"
          rules={[{ max: 120, message: "Max 120 characters" }]}
        >
          <Input
            size="large"
            placeholder="Full name"
            maxLength={120}
            autoComplete="name"
          />
        </Form.Item>
      </Section>

      <Section
        icon={<PhoneOutlined />}
        title="Contact"
        hint={
          requirePrimaryContact
            ? "Primary is required · Secondary is optional"
            : "Primary recommended · leave blank to keep legacy empty values"
        }
      >
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="phone"
              label="Primary contact number"
              validateFirst
              rules={
                requirePrimaryContact
                  ? requiredMobileRules
                  : optionalPrimaryMobileRules
              }
              getValueFromEvent={(e) => normalizeMobile(e?.target?.value)}
            >
              <Input
                size="large"
                addonBefore="+91"
                placeholder="9876543210"
                maxLength={10}
                inputMode="numeric"
                autoComplete="tel-national"
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="secondaryPhone"
              label="Secondary contact number"
              dependencies={["phone"]}
              rules={optionalMobileRules("phone")}
              getValueFromEvent={(e) => normalizeMobile(e?.target?.value)}
            >
              <Input
                size="large"
                addonBefore="+91"
                placeholder="Optional"
                maxLength={10}
                inputMode="numeric"
                autoComplete="off"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="email"
              label="Primary email"
              validateFirst
              rules={
                requirePrimaryContact
                  ? requiredEmailRules
                  : optionalPrimaryEmailRules
              }
            >
              <Input
                size="large"
                type="email"
                placeholder="vendor@example.com"
                maxLength={120}
                autoComplete="email"
                prefix={<MailOutlined style={{ color: "#94a3b8" }} />}
                onBlur={(e) => {
                  const next = e.target.value.trim().toLowerCase();
                  if (next !== e.target.value) {
                    form.setFieldValue("email", next);
                  }
                }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="secondaryEmail"
              label="Secondary email"
              dependencies={["email"]}
              rules={optionalEmailRules("email")}
            >
              <Input
                size="large"
                type="email"
                placeholder="Optional"
                maxLength={120}
                autoComplete="off"
                onBlur={(e) => {
                  const next = e.target.value.trim().toLowerCase();
                  if (next !== e.target.value) {
                    form.setFieldValue("secondaryEmail", next);
                  }
                }}
              />
            </Form.Item>
          </Col>
        </Row>
      </Section>

      <Section icon={<EnvironmentOutlined />} title="Address & tax">
        <Form.Item
          name="gstNumber"
          label="GSTIN"
          extra="Leave blank if not GST-registered"
          getValueFromEvent={(e) =>
            String(e?.target?.value ?? "")
              .replace(/\s/g, "")
              .toUpperCase()
              .slice(0, 15)
          }
          rules={[
            {
              validator: async (_, value) => {
                const text = String(value ?? "").trim();
                if (!text) return Promise.resolve();
                if (!GSTIN.test(text)) {
                  return Promise.reject(
                    new Error("Enter a valid GSTIN (e.g. 27AAAAA0000A1Z5)"),
                  );
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <Input
            size="large"
            placeholder="27AAAAA0000A1Z5"
            maxLength={15}
            prefix={<IdcardOutlined style={{ color: "#94a3b8" }} />}
            style={{ textTransform: "uppercase", letterSpacing: 0.4 }}
          />
        </Form.Item>

        <Form.Item name="address" label="Address" rules={[{ max: 500 }]}>
          <Input.TextArea
            rows={3}
            placeholder="Building, street, area"
            maxLength={500}
            showCount
          />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} sm={8}>
            <Form.Item name="city" label="City" rules={[{ max: 100 }]}>
              <Input size="large" placeholder="City" maxLength={100} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="state" label="State" rules={[{ max: 100 }]}>
              <Input size="large" placeholder="State" maxLength={100} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item
              name="pincode"
              label="PIN code"
              getValueFromEvent={(e) => digitsOnly(e?.target?.value, 6)}
              rules={[
                {
                  validator: async (_, value) => {
                    const text = String(value ?? "").trim();
                    if (!text) return Promise.resolve();
                    if (!PINCODE.test(text)) {
                      return Promise.reject(
                        new Error("PIN code must be 6 digits"),
                      );
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <Input
                size="large"
                placeholder="411001"
                maxLength={6}
                inputMode="numeric"
              />
            </Form.Item>
          </Col>
        </Row>
      </Section>

      <Section
        icon={<AppstoreOutlined />}
        title="What they supply"
        hint="At least one of each"
      >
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
      </Section>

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

const emptyToNull = (value) => {
  const text = String(value ?? "").trim();
  return text || null;
};

export function vendorPayloadFromValues(values) {
  return {
    name: values.name?.trim(),
    contactName: emptyToNull(values.contactName),
    phone: normalizeMobile(values.phone) || null,
    secondaryPhone: normalizeMobile(values.secondaryPhone) || null,
    email: emptyToNull(values.email)?.toLowerCase() || null,
    secondaryEmail: emptyToNull(values.secondaryEmail)?.toLowerCase() || null,
    gstNumber: emptyToNull(values.gstNumber)?.toUpperCase() || null,
    address: emptyToNull(values.address),
    city: emptyToNull(values.city),
    state: emptyToNull(values.state),
    pincode: digitsOnly(values.pincode, 6) || null,
    services: normalizeLabelList(values.services),
    brands: normalizeLabelList(values.brands),
    ...(values.isActive !== undefined
      ? { isActive: Boolean(values.isActive) }
      : {}),
  };
}

/** Map API vendor → form list fields (always at least one row). */
export function vendorFormValuesFromApi(vendor) {
  const toList = (arr) => (Array.isArray(arr) && arr.length ? arr : [""]);
  return {
    name: vendor.name,
    contactName: vendor.contactName,
    phone: normalizeMobile(vendor.phone),
    secondaryPhone: normalizeMobile(vendor.secondaryPhone),
    email: vendor.email,
    secondaryEmail: vendor.secondaryEmail,
    gstNumber: vendor.gstNumber,
    address: vendor.address,
    city: vendor.city,
    state: vendor.state,
    pincode: digitsOnly(vendor.pincode, 6),
    services: toList(vendor.services),
    brands: toList(vendor.brands),
    isActive: vendor.isActive !== false,
  };
}
