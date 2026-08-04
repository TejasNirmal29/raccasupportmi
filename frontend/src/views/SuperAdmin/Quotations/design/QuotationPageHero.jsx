import React from "react";
import { Flex, Typography } from "antd";
import { Q } from "./tokens";

const { Text } = Typography;

function BannerIllustration() {
  return (
    <svg
      viewBox="0 0 400 120"
      style={{ position: "absolute", right: 0, top: 0, height: "100%", opacity: 0.35 }}
      aria-hidden
    >
      <rect x="280" y="20" width="80" height="60" rx="8" fill="#fff" opacity="0.5" />
      <rect x="300" y="35" width="50" height="6" rx="3" fill={Q.brand} />
      <rect x="300" y="48" width="40" height="4" rx="2" fill="#94a3b8" />
      <circle cx="120" cy="60" r="35" fill="#fff" opacity="0.2" />
      <path d="M100 55 L115 70 L140 45" stroke="#fff" strokeWidth="4" fill="none" />
    </svg>
  );
}

export default function QuotationPageHero({
  title,
  subtitle,
  breadcrumbs = [],
  extra,
  kpiStrip,
}) {
  return (
    <div
      style={{
        position: "relative",
        borderRadius: Q.radius,
        overflow: "hidden",
        marginBottom: Q.spacing.md,
        background: `linear-gradient(135deg, ${Q.brand} 0%, #4a1130 50%, ${Q.purple} 100%)`,
        minHeight: 120,
      }}
    >
      <BannerIllustration />
      <div
        style={{
          position: "relative",
          padding: Q.spacing.md,
          backdropFilter: "blur(12px)",
          background: "rgba(255,255,255,0.08)",
        }}
      >
        {breadcrumbs.length > 0 && (
          <Flex gap={8} wrap="wrap" style={{ marginBottom: 8 }}>
            {breadcrumbs.map((crumb, i) => (
              <Text key={i} style={{ color: "rgba(255,255,255,0.85)", fontSize: 12 }}>
                {i > 0 ? " / " : ""}
                {crumb}
              </Text>
            ))}
          </Flex>
        )}
        <Flex justify="space-between" align="flex-start" wrap="wrap" gap={16}>
          <div>
            <Typography.Title level={3} style={{ color: "#fff", margin: 0 }}>
              {title}
            </Typography.Title>
            {subtitle && (
              <Text style={{ color: "rgba(255,255,255,0.9)", display: "block", marginTop: 4 }}>
                {subtitle}
              </Text>
            )}
          </div>
          {extra && <Flex gap={8} wrap="wrap">{extra}</Flex>}
        </Flex>
        {kpiStrip && <div style={{ marginTop: 16 }}>{kpiStrip}</div>}
      </div>
    </div>
  );
}
