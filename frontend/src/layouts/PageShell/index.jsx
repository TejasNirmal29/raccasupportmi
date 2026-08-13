import React from "react";
import { useNavigate } from "react-router-dom";
import { Flex, Typography, Button, Grid } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;
const { useBreakpoint } = Grid;

export default function PageShell({
  title,
  subtitle,
  backPath,
  roleTag,
  children,
  extra,
  embedded = false,
}) {
  const navigate = useNavigate();
  const screens = useBreakpoint();

  const isMobile = !screens.md;
  const isTablet = screens.md && !screens.lg;

  if (embedded) {
    return (
      <Flex vertical gap={12} style={{ minHeight: 0 }}>
        {extra ? (
          <Flex justify="flex-end" wrap="wrap" gap={8}>
            {extra}
          </Flex>
        ) : null}
        {children}
      </Flex>
    );
  }

  return (
    <Flex
      vertical
      className="full-height-with-header"
      style={{ background: "var(--background)", minHeight: 0 }}
    >
      <Flex
        vertical
        style={{
          background: "#ffffff",
          padding: isMobile
            ? "var(--space-4)"
            : isTablet
              ? "18px 28px"
              : "var(--space-5) var(--space-6)",
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}
      >
        <Flex
          align={isMobile ? "flex-start" : "center"}
          gap={isMobile ? 10 : 16}
          wrap={isMobile ? "wrap" : "nowrap"}
        >
          {backPath && (
            <Button
              type="text"
              shape="circle"
              aria-label="Go back"
              icon={
                <ArrowLeftOutlined
                  style={{
                    color: "var(--brand)",
                    fontSize: isMobile ? 14 : 16,
                  }}
                />
              }
              onClick={() => navigate(backPath)}
              size={isMobile ? "small" : "middle"}
              style={{
                background: "#f5f5f5",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                width: isMobile ? 32 : 36,
                height: isMobile ? 32 : 36,
                minWidth: isMobile ? 32 : 36,
              }}
            />
          )}

          <Flex vertical style={{ flex: 1, minWidth: 0 }}>
            {roleTag && (
              <Flex align="center" gap={6} style={{ marginBottom: 3 }}>
                <div
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: "50%",
                    background: "var(--gold)",
                    flexShrink: 0,
                  }}
                />
                <Text
                  style={{
                    fontSize: isMobile ? 9 : 10,
                    fontWeight: 700,
                    color: "#999",
                    letterSpacing: 1.5,
                    textTransform: "uppercase",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {roleTag}
                </Text>
              </Flex>
            )}

            <Title
              level={isMobile ? 5 : isTablet ? 4 : 3}
              className="page-shell-title"
              style={{
                margin: 0,
                fontWeight: 700,
                letterSpacing: "-0.5px",
                lineHeight: 1.25,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: isMobile ? "nowrap" : "normal",
              }}
            >
              {title}
            </Title>

            {subtitle && (
              <Text
                className="page-shell-subtitle"
                style={{
                  fontSize: isMobile ? 12 : isTablet ? 13 : 14,
                  marginTop: 4,
                  lineHeight: 1.45,
                  display: "block",
                }}
              >
                {subtitle}
              </Text>
            )}
          </Flex>

          {extra && (
            <div
              style={{
                flexShrink: 0,
                width: isMobile ? "100%" : "auto",
                marginLeft: isMobile ? 0 : undefined,
              }}
            >
              {extra}
            </div>
          )}
        </Flex>
      </Flex>

      <Flex
        vertical
        style={{
          flex: 1,
          padding: isMobile
            ? "var(--space-4)"
            : isTablet
              ? "var(--space-5) 28px"
              : "var(--space-6)",
          width: "100%",
          maxWidth: "var(--max-width)",
          margin: "0 auto",
          minHeight: 0,
          overflowY: "auto",
          boxSizing: "border-box",
          gap: "var(--space-4)",
        }}
      >
        {children}
      </Flex>
    </Flex>
  );
}
