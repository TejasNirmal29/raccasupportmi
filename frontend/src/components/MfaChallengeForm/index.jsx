import React, { useState } from "react";
import { Form, Input, Button, Typography, Flex, Space } from "antd";
import { SafetyCertificateOutlined } from "@ant-design/icons";

const { Text, Title } = Typography;

/**
 * Shared TOTP / backup-code step after password login.
 */
export default function MfaChallengeForm({
  brand = "#701a40",
  loading,
  onSubmit,
  onBack,
  title = "Authenticator code",
  subtitle = "Enter the 6-digit code from your authenticator app, or a backup code.",
}) {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async (values) => {
    setSubmitting(true);
    try {
      await onSubmit(String(values.code || "").trim());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Flex vertical align="center" style={{ width: "100%" }}>
      <SafetyCertificateOutlined
        style={{ fontSize: 36, color: brand, marginBottom: 12 }}
      />
      <Title level={4} style={{ margin: 0, textAlign: "center" }}>
        {title}
      </Title>
      <Text
        type="secondary"
        style={{ textAlign: "center", marginBottom: 20, display: "0 8px" }}
      >
        {subtitle}
      </Text>
      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        style={{ width: "100%" }}
        requiredMark={false}
      >
        <Form.Item
          name="code"
          rules={[
            { required: true, message: "Enter your code" },
            { min: 6, message: "Code is too short" },
          ]}
        >
          <Input
            size="large"
            placeholder="123456 or backup code"
            autoFocus
            autoComplete="one-time-code"
            inputMode="text"
            style={{ borderRadius: 8, letterSpacing: 2, textAlign: "center" }}
          />
        </Form.Item>
        <Space direction="vertical" style={{ width: "100%" }} size={8}>
          <Button
            type="primary"
            htmlType="submit"
            block
            loading={loading || submitting}
            style={{ height: 45, background: brand, borderColor: brand }}
          >
            Verify & continue
          </Button>
          {onBack && (
            <Button type="link" block onClick={onBack} disabled={loading}>
              Back to password
            </Button>
          )}
        </Space>
      </Form>
    </Flex>
  );
}
