import React from "react";
import { Card, Flex, Typography } from "antd";

const { Text } = Typography;

export function SCard({ title, icon, children, extra, brand, style }) {
  return (
    <Card
      size="small"
      bordered={false}
      style={{
        borderRadius: 14,
        boxShadow: "0 2px 12px rgba(0, 0, 0, 0.06)",
        ...style,
      }}
      title={
        <Flex align="center" gap={8}>
          <span style={{ color: brand, fontSize: 14 }}>{icon}</span>
          <Text style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>
            {title}
          </Text>
        </Flex>
      }
      extra={extra}
    >
      {children}
    </Card>
  );
}

export function formatDateTime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getOptionsPayload(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

export function expenseListPath(isEmployee) {
  return isEmployee ? "/technician/expenses" : "/super-admin/expenses";
}
