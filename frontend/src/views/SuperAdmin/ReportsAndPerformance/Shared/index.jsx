// src/pages/super-admin/Reports/Shared.jsx
// NOTE: Filename capitalised to match import in SuperAdminReports.jsx ("./Shared")
import React from "react";
import { Flex, Progress, Tag, Typography } from "antd";
import { TrophyOutlined } from "@ant-design/icons";

const { Text } = Typography;

// ─── Design tokens ────────────────────────────────────────────────────────────
// Single source-of-truth for both SuperAdminReports and MyReport (import from here)
export const C = {
  brand: "#701a40", // was "#1d4ed8" in old Shared — unified to brand maroon
  success: "#15803d",
  warn: "#d97706",
  danger: "#dc2626",
  purple: "#7c3aed",
  sky: "#0284c7",
  border: "#e2e8f0",
};

export const CARD_STYLE = {
  borderRadius: 12,
  border: `1px solid ${C.border}`,
  boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
};

export const fmt = (n) => (n ?? 0).toLocaleString();

export const PRESET_OPTIONS = [
  { label: "Today", value: "today" },
  { label: "Yesterday", value: "yesterday" },
  { label: "This Week", value: "this_week" },
  { label: "Last Week", value: "last_week" },
  { label: "This Month", value: "this_month" },
  { label: "Last Month", value: "last_month" },
];

// ─── KPI Card ─────────────────────────────────────────────────────────────────
export function KpiCard({
  icon,
  label,
  value,
  sub,
  color = C.brand,
  suffix = "",
}) {
  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 12,
        border: `1px solid ${C.border}`,
        boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
        padding: "12px 16px",
        height: "100%",
      }}
    >
      <Flex gap={12} align="center">
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 10,
            flexShrink: 0,
            background: `${color}18`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            color,
          }}
        >
          {icon}
        </div>
        <div style={{ minWidth: 0 }}>
          <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
            {label}
          </Text>
          <Flex align="baseline" gap={3}>
            <Text strong style={{ fontSize: 20, lineHeight: 1.2, color }}>
              {value ?? 0}
            </Text>
            {suffix && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                {suffix}
              </Text>
            )}
          </Flex>
          {sub && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              {sub}
            </Text>
          )}
        </div>
      </Flex>
    </div>
  );
}

// ─── Status tag ───────────────────────────────────────────────────────────────
export function StatusTag({ s }) {
  const MAP = {
    PENDING: ["orange", "Pending"],
    PARTIAL_DONE: ["purple", "Partial"],
    DONE: ["green", "Done"],
  };
  const [color, label] = MAP[s] ?? ["default", s ?? "—"];
  return (
    <Tag color={color} style={{ margin: 0, fontWeight: 600 }}>
      {label}
    </Tag>
  );
}

// ─── Priority tag ─────────────────────────────────────────────────────────────
export function PriorityTag({ p }) {
  const MAP = {
    HIGH: ["red", "High"],
    URGENT: ["magenta", "Urgent"],
    NORMAL: ["blue", "Normal"],
    LOW: ["green", "Low"],
  };
  const [color, label] = MAP[p] ?? ["default", p ?? "—"];
  return (
    <Tag color={color} style={{ margin: 0 }}>
      {label}
    </Tag>
  );
}

// ─── Rank badge ───────────────────────────────────────────────────────────────
export function RankBadge({ rank }) {
  if (rank === 1)
    return <TrophyOutlined style={{ color: "#faad14", fontSize: 17 }} />;
  if (rank === 2)
    return <TrophyOutlined style={{ color: "#bfbfbf", fontSize: 16 }} />;
  if (rank === 3)
    return <TrophyOutlined style={{ color: "#d46b08", fontSize: 15 }} />;
  return (
    <Text type="secondary" style={{ fontSize: 12 }}>
      #{rank}
    </Text>
  );
}

// ─── Completion bar ───────────────────────────────────────────────────────────
export function CompletionBar({ rate }) {
  const n = rate ?? 0;
  const color = n >= 75 ? C.success : n >= 40 ? C.warn : C.danger;
  return (
    <Flex align="center" gap={6}>
      <div
        style={{
          width: 60,
          height: 6,
          borderRadius: 3,
          background: "#f1f5f9",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${Math.min(n, 100)}%`,
            height: "100%",
            background: color,
            borderRadius: 3,
            transition: "width 0.4s ease",
          }}
        />
      </div>
      <Text style={{ color, fontWeight: 700, fontSize: 11, minWidth: 30 }}>
        {n}%
      </Text>
    </Flex>
  );
}
