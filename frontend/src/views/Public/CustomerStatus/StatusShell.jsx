import React, { useEffect } from "react";
import { Card, Flex, Result, Spin, Typography } from "antd";
import Logo from "@components/Logo";

const { Title, Text } = Typography;

export default function StatusShell({ title, subtitle, loading, error, children }) {
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    const previous = meta.getAttribute("content");
    meta.setAttribute("content", "noindex, nofollow");
    return () => {
      if (created) {
        meta.remove();
        return;
      }
      if (previous == null) meta.removeAttribute("content");
      else meta.setAttribute("content", previous);
    };
  }, []);

  return (
    <Flex
      align="center"
      justify="center"
      style={{
        minHeight: "100dvh",
        background: "#f4f6f8",
        padding: 16,
      }}
    >
      <Card
        style={{
          width: "100%",
          maxWidth: 720,
          borderRadius: 8,
          border: "1px solid #d9dfe7",
          boxShadow: "0 8px 24px rgba(15, 23, 42, 0.1)",
        }}
        styles={{ body: { padding: "28px 28px 24px" } }}
      >
        <Flex vertical align="center" style={{ marginBottom: 20 }}>
          <Logo size="large" />
          <Title level={4} style={{ margin: "16px 0 0" }}>
            {title}
          </Title>
          {subtitle ? (
            <Text
              type="secondary"
              style={{
                fontSize: 13,
                marginTop: 4,
                textAlign: "center",
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </Flex>
        {loading ? (
          <Flex justify="center" style={{ padding: 40 }}>
            <Spin aria-label="Loading service status" tip="Loading service status" />
          </Flex>
        ) : error ? (
          <Result
            status="warning"
            title="Link unavailable"
            subTitle={error}
          />
        ) : (
          children
        )}
      </Card>
    </Flex>
  );
}
