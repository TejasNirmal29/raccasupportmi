import React from "react";
import { Alert, Button, Col, Form, Input, Row, Typography } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { Q } from "../design/tokens";

const { Text, Paragraph } = Typography;

/**
 * PDF footer "From," sign-off — visible on every create/edit.
 * Prefills from profile (Fill from profile resets). Technicians: all four required;
 * designation defaults to "Technician" when the profile has none.
 */
export default function QuotationFromSection({
  required = false,
  showAutofill = false,
  onAutofill,
  companyName = "Company",
}) {
  const fromName = Form.useWatch("fromName");
  const fromTitle = Form.useWatch("fromTitle");
  const fromPhone = Form.useWatch("fromPhone");
  const fromEmail = Form.useWatch("fromEmail");

  const requiredRule = required
    ? [{ required: true, whitespace: true, message: "Required" }]
    : [];

  const contactLine = [fromPhone, fromEmail].filter(Boolean).join("  ·  ");

  return (
    <>
      <Alert
        type={required ? "warning" : "info"}
        showIcon
        style={{ marginBottom: 16 }}
        message={
          required
            ? "Prefilled from your profile — confirm name, designation, phone, and email before saving."
            : "Prefilled from your profile (designation is optional). Edit any field before saving."
        }
        action={
          showAutofill && onAutofill ? (
            <Button size="small" icon={<ReloadOutlined />} onClick={onAutofill}>
              Fill from profile
            </Button>
          ) : null
        }
      />

      <Row gutter={[16, 0]}>
        <Col xs={24} md={12}>
          <Form.Item
            name="fromName"
            label="Name"
            rules={requiredRule}
            normalize={(v) => (typeof v === "string" ? v.trimStart() : v)}
          >
            <Input placeholder="Full name" allowClear autoComplete="name" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="fromTitle"
            label="Designation"
            rules={requiredRule}
            normalize={(v) => (typeof v === "string" ? v.trimStart() : v)}
            extra={
              required
                ? undefined
                : "Optional — set on your profile to autofill here."
            }
          >
            <Input placeholder="e.g. Technical Director" allowClear />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="fromPhone"
            label="Phone"
            rules={requiredRule}
            normalize={(v) => (typeof v === "string" ? v.trimStart() : v)}
          >
            <Input placeholder="+91-…" allowClear autoComplete="tel" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="fromEmail"
            label="Email"
            rules={[
              ...requiredRule,
              { type: "email", message: "Enter a valid email" },
            ]}
            normalize={(v) => (typeof v === "string" ? v.trimStart() : v)}
          >
            <Input
              type="email"
              placeholder="name@company.com"
              allowClear
              autoComplete="email"
            />
          </Form.Item>
        </Col>
      </Row>

      {(fromName || fromTitle || contactLine) && (
        <div
          style={{
            marginTop: 4,
            padding: "12px 14px",
            borderRadius: Q.radiusSm,
            border: `1px dashed ${Q.border}`,
            background: Q.bg,
          }}
        >
          <Text
            type="secondary"
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
            }}
          >
            PDF preview
          </Text>
          <div style={{ marginTop: 8, lineHeight: 1.45 }}>
            <div>
              <Text strong>
                From, {companyName}
              </Text>
            </div>
            {fromName ? <div>{fromName}</div> : null}
            {fromTitle ? (
              <div>
                <Text strong>{fromTitle}</Text>
              </div>
            ) : null}
            {contactLine ? (
              <div>
                <Text type="secondary">{contactLine}</Text>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {!fromName && !fromTitle && !contactLine ? (
        <Paragraph type="secondary" style={{ marginBottom: 0, marginTop: 4 }}>
          Appears below bank details on the quotation PDF.
        </Paragraph>
      ) : null}
    </>
  );
}
