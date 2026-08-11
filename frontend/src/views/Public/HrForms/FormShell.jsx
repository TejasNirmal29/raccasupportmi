import React, { useEffect } from "react";
import { Card, Flex, Result, Spin, Typography } from "antd";
import Logo from "@components/Logo";

const { Title, Text } = Typography;

const BRAND = "#1E88E5";
const DARK = "#1a1c2d";

export default function FormShell({ title, subtitle, loading, error, children }) {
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
        background: `radial-gradient(circle at 50% 0%, ${BRAND} 0%, ${DARK} 100%)`,
        padding: 16,
      }}
    >
      <Card
        style={{
          width: "100%",
          maxWidth: 560,
          borderRadius: 20,
          background: "rgba(255, 255, 255, 0.98)",
          boxShadow: "0 24px 48px rgba(0,0,0,0.3)",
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
              style={{
                color: "#888",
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
            <Spin />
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
