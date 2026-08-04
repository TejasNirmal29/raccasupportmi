// Shared vendor form fields for Create + Edit
import React from "react";
import { Col, Form, Input, Row, Switch } from "antd";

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
    ...(values.isActive !== undefined ? { isActive: Boolean(values.isActive) } : {}),
  };
}
