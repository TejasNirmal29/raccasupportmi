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
}) {
  const navigate = useNavigate();
  const screens = useBreakpoint();

  const isMobile = !screens.md;
  const isTablet = screens.md && !screens.lg;

  return (
    <Flex
      vertical
      className="full-height-with-header"
      style={{ background: "var(--background)", minHeight: 0 }}
    >
      {/* ── Page Header ── */}
      <Flex
        vertical
        style={{
          background: "#ffffff",
          padding: isMobile
            ? "30px 16px"
            : isTablet
              ? "18px 28px"
              : "24px 40px",
          borderBottom: "1px solid #d1dbdb",
          // Prevent header from shrinking on small screens
          flexShrink: 0,
        }}
      >
        <Flex align="center" gap={isMobile ? 10 : 16} wrap="nowrap">
          {/* Back Button */}
          {backPath && (
            <Button
              type="text"
              shape="circle"
              icon={
                <ArrowLeftOutlined
                  style={{
                    color: "var(--primary)",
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

          {/* Title block — takes remaining space */}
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
                    // Prevent roleTag overflow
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
              style={{
                color: "var(--primary)",
                margin: 0,
                fontWeight: 700,
                letterSpacing: "-0.5px",
                lineHeight: 1.2,
                // Prevent long titles from breaking layout
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: isMobile ? "nowrap" : "normal",
              }}
            >
              {title}
            </Title>

            {subtitle && (
              <Text
                style={{
                  color: "#666",
                  fontSize: isMobile ? 11 : isTablet ? 13 : 14,
                  marginTop: 2,
                  // Allow subtitle to wrap on mobile
                  lineHeight: 1.4,
                  display: "block",
                }}
              >
                {subtitle}
              </Text>
            )}
          </Flex>

          {/* Extra slot — right-aligned, shrinks gracefully */}
          {extra && (
            <div
              style={{
                flexShrink: 0,
                maxWidth: isMobile ? 120 : "unset",
              }}
            >
              {extra}
            </div>
          )}
        </Flex>
      </Flex>

      {/* ── Page Body ── */}
      <Flex
        vertical
        style={{
          flex: 1,
          padding: isMobile
            ? "16px 16px"
            : isTablet
              ? "24px 28px"
              : "32px 40px",
          width: "100%",
          maxWidth: "var(--max-width)",
          margin: "0 auto",
          // Ensure body scrolls independently on mobile
          minHeight: 0,
          overflowY: "auto",
          boxSizing: "border-box",
        }}
      >
        {children}
      </Flex>
    </Flex>
  );
}
