import React from "react";
import { Button, Typography } from "antd";
import { FileSearchOutlined } from "@ant-design/icons";
import { Q } from "./tokens";

const { Title, Text } = Typography;

export default function QuotationEmptyState({
  title = "No quotations yet",
  description = "Create your first quotation to get started.",
  actionLabel,
  onAction,
  icon,
}) {
  return (
    <div
      style={{
        textAlign: "center",
        padding: Q.spacing.xl,
        background: Q.white,
        borderRadius: Q.radius,
        border: `1px dashed ${Q.border}`,
      }}
    >
      <div style={{ fontSize: 48, color: Q.muted, marginBottom: Q.spacing.sm }}>
        {icon || <FileSearchOutlined />}
      </div>
      <Title level={4} style={{ marginBottom: 8 }}>
        {title}
      </Title>
      <Text type="secondary" style={{ display: "block", marginBottom: Q.spacing.md }}>
        {description}
      </Text>
      {actionLabel && onAction && (
        <Button type="primary" onClick={onAction} style={{ background: Q.brand }}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

