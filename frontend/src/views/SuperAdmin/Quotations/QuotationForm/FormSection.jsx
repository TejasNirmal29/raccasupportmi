import React from "react";
import { Card, Space } from "antd";
import { Q } from "../design/tokens";

export default function FormSection({ title, children, style, extra, icon }) {
  return (
    <Card
      bordered={false}
      title={
        icon ? (
          <Space size={8}>
            {icon}
            <span>{title}</span>
          </Space>
        ) : (
          title
        )
      }
      extra={extra}
      style={{
        marginBottom: 16,
        borderRadius: Q.radius,
        border: `1px solid ${Q.border}`,
        boxShadow: Q.shadow,
        ...style,
      }}
      styles={{
        header: {
          borderBottom: `1px solid ${Q.border}`,
          fontWeight: 600,
        },
        body: { paddingTop: 16 },
      }}
    >
      {children}
    </Card>
  );
}
