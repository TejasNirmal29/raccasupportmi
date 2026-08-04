import React, { useEffect } from "react";
import { Card, Checkbox, Col, Flex, Form, Input, Row, Tag, Typography } from "antd";
import {
  billingValuesToShipping,
  QUOTATION_ADDRESS_LIMITS,
} from "../quotationUtils";
import { Q } from "../design/tokens";

const { Text } = Typography;

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;

function AddressFields({ prefix, disabled = false, requireCore = true }) {
  const isBilling = prefix === "billing";
  const companyName = isBilling ? "billingCompanyName" : "shippingCompanyName";
  const contactName = isBilling ? "billingContactName" : "shippingContactName";
  const phoneKey = isBilling ? "billingPhone" : "shippingPhone";
  const address = isBilling ? "billingAddress" : "shippingAddress";
  const city = isBilling ? "billingCity" : "shippingCity";
  const state = isBilling ? "billingState" : "shippingState";
  const pincode = isBilling ? "billingPincode" : "shippingPincode";
  const gstNumber = isBilling ? "billingGstNumber" : "shippingGstNumber";

  return (
    <>
      <Form.Item
        name={companyName}
        label="Company"
        rules={[
          {
            required: requireCore && !disabled,
            message: "Enter company name",
          },
        ]}
      >
        <Input
          size="large"
          disabled={disabled}
          maxLength={QUOTATION_ADDRESS_LIMITS.companyName}
          placeholder="Company name"
        />
      </Form.Item>
      <Row gutter={12}>
        <Col xs={24} sm={12}>
          <Form.Item name={contactName} label="Contact person">
            <Input
              size="large"
              disabled={disabled}
              maxLength={QUOTATION_ADDRESS_LIMITS.contactName}
              placeholder="POC name"
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name={phoneKey} label="Phone">
            <Input
              size="large"
              disabled={disabled}
              maxLength={QUOTATION_ADDRESS_LIMITS.phone}
              placeholder="Contact phone"
            />
          </Form.Item>
        </Col>
      </Row>
      <Form.Item
        name={address}
        label="Street address"
        rules={[
          {
            required: requireCore && !disabled,
            message: "Enter street address",
          },
        ]}
      >
        <Input.TextArea
          disabled={disabled}
          rows={2}
          maxLength={QUOTATION_ADDRESS_LIMITS.address}
          placeholder="Building, street, area"
        />
      </Form.Item>
      <Row gutter={12}>
        <Col xs={24} sm={8}>
          <Form.Item
            name={city}
            label="City"
            rules={[
              {
                required: requireCore && !disabled,
                message: "Enter city",
              },
            ]}
          >
            <Input
              size="large"
              disabled={disabled}
              maxLength={QUOTATION_ADDRESS_LIMITS.city}
              placeholder="City"
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            name={state}
            label="State"
            rules={[
              {
                required: requireCore && !disabled,
                message: "Enter state",
              },
            ]}
          >
            <Input
              size="large"
              disabled={disabled}
              maxLength={QUOTATION_ADDRESS_LIMITS.state}
              placeholder="State"
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item name={pincode} label="PIN code">
            <Input
              size="large"
              disabled={disabled}
              maxLength={QUOTATION_ADDRESS_LIMITS.pincode}
              placeholder="PIN"
            />
          </Form.Item>
        </Col>
      </Row>
      <Form.Item
        name={gstNumber}
        label="GSTIN"
        rules={[
          {
            validator(_, value) {
              const v = String(value ?? "").trim();
              if (!v) return Promise.resolve();
              if (v.length !== 15 || !GSTIN_PATTERN.test(v)) {
                return Promise.reject(
                  new Error("GSTIN should be a 15-character GST number"),
                );
              }
              return Promise.resolve();
            },
          },
        ]}
        validateTrigger="onBlur"
      >
        <Input
          size="large"
          disabled={disabled}
          maxLength={QUOTATION_ADDRESS_LIMITS.gstNumber}
          placeholder="15-character GST number"
        />
      </Form.Item>
    </>
  );
}

export default function QuotationAddressSection({
  form,
  isInterState = false,
  gstEnabled = true,
}) {
  const shippingSameAsBilling =
    Form.useWatch("shippingSameAsBilling", form) !== false;
  const billingState = Form.useWatch("billingState", form);
  const placeOfSupply =
    typeof billingState === "string" ? billingState.trim() : "";
  const billingSnapshot = Form.useWatch(
    [
      "billingCompanyName",
      "billingContactName",
      "billingPhone",
      "billingAddress",
      "billingCity",
      "billingState",
      "billingPincode",
      "billingGstNumber",
    ],
    form,
  );

  useEffect(() => {
    if (!shippingSameAsBilling || !billingSnapshot) return;
    const current = form.getFieldsValue(SHIPPING_FIELD_NAMES);
    const next = billingValuesToShipping(
      Object.fromEntries(
        BILLING_FIELD_NAMES.map((key, index) => [key, billingSnapshot[index]]),
      ),
    );
    const changed = SHIPPING_FIELD_NAMES.some((key) => current[key] !== next[key]);
    if (changed) {
      form.setFieldsValue(next);
    }
  }, [billingSnapshot, shippingSameAsBilling, form]);

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={12}>
        <Card
          size="small"
          title="Billing address"
          style={{
            height: "100%",
            borderRadius: Q.radiusSm,
            border: `1px solid ${Q.border}`,
          }}
          styles={{ body: { paddingTop: 12 } }}
        >
          <Text
            type="secondary"
            style={{ display: "block", marginBottom: 12, fontSize: 12 }}
          >
            Filled from the selected customer. Edit if needed for this quote.
          </Text>
          <AddressFields prefix="billing" requireCore />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card
          size="small"
          title="Shipping address"
          style={{
            height: "100%",
            borderRadius: Q.radiusSm,
            border: `1px solid ${Q.border}`,
          }}
          styles={{ body: { paddingTop: 12 } }}
        >
          <Form.Item
            name="shippingSameAsBilling"
            valuePropName="checked"
            style={{ marginBottom: 12 }}
          >
            <Checkbox>Same as billing address</Checkbox>
          </Form.Item>
          {shippingSameAsBilling ? (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: Q.radiusSm,
                background: Q.bg,
                border: `1px solid ${Q.border}`,
              }}
            >
              <Text type="secondary" style={{ fontSize: 12 }}>
                Matches billing on the PDF.
              </Text>
              <BillingPreview form={form} />
            </div>
          ) : (
            <>
              <Text
                type="secondary"
                style={{ display: "block", marginBottom: 12, fontSize: 12 }}
              >
                Different delivery address for this quote.
              </Text>
              <AddressFields prefix="shipping" requireCore />
            </>
          )}
        </Card>
      </Col>
      <Col span={24}>
        {gstEnabled ? (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: Q.radiusSm,
              background: Q.bg,
              border: `1px solid ${Q.border}`,
            }}
          >
            <Flex align="center" gap={10} wrap="wrap">
              <Text style={{ fontSize: 13 }}>
                Place of supply:{" "}
                <Text strong>{placeOfSupply || "—"}</Text>
              </Text>
              <Tag color={isInterState ? "blue" : "green"} style={{ margin: 0 }}>
                Tax: {isInterState ? "IGST" : "CGST + SGST"}
              </Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Destination-based: company GST state vs billing GSTIN / bill-to
                state.
              </Text>
            </Flex>
          </div>
        ) : null}
      </Col>
    </Row>
  );
}

const BILLING_FIELD_NAMES = [
  "billingCompanyName",
  "billingContactName",
  "billingPhone",
  "billingAddress",
  "billingCity",
  "billingState",
  "billingPincode",
  "billingGstNumber",
];

const SHIPPING_FIELD_NAMES = [
  "shippingCompanyName",
  "shippingContactName",
  "shippingPhone",
  "shippingAddress",
  "shippingCity",
  "shippingState",
  "shippingPincode",
  "shippingGstNumber",
];

function BillingPreview({ form }) {
  const billing = Form.useWatch(BILLING_FIELD_NAMES, form);
  if (!billing) return null;

  const [
    companyName,
    contactName,
    phone,
    address,
    city,
    state,
    pincode,
    gstNumber,
  ] = billing;

  if (!companyName && !address) return null;

  const lines = [];
  if (companyName) lines.push(companyName);
  if (contactName || phone) {
    lines.push([contactName, phone].filter(Boolean).join(" · "));
  }
  if (address) lines.push(address);
  const locality = [city, pincode, state].filter(Boolean).join(", ");
  if (locality) lines.push(locality);
  if (gstNumber) lines.push(`GSTIN: ${gstNumber}`);

  return (
    <div style={{ marginTop: 10 }}>
      {lines.map((line) => (
        <div
          key={line}
          style={{ fontSize: 13, color: Q.text, lineHeight: 1.5 }}
        >
          {line}
        </div>
      ))}
    </div>
  );
}

export function applyCustomerBillingToForm(
  form,
  customer,
  { keepShippingSync = true } = {},
) {
  if (!customer) return;
  const billing = {
    billingCompanyName: customer.companyName ?? "",
    billingContactName: customer.pocName ?? "",
    billingPhone: customer.pocPhone ?? "",
    billingAddress: customer.address ?? "",
    billingCity: customer.city ?? "",
    billingState: customer.state ?? "",
    billingPincode: customer.pincode ?? "",
    billingGstNumber: customer.gstNumber ?? "",
  };
  const patch = { ...billing };
  const sameAsBilling = form.getFieldValue("shippingSameAsBilling") !== false;
  if (keepShippingSync && sameAsBilling) {
    Object.assign(patch, billingValuesToShipping(billing));
  }
  form.setFieldsValue(patch);
}
