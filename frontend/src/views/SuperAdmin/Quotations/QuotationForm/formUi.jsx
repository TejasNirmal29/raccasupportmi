import React from "react";
import { Button, Flex } from "antd";
import { Q } from "../design/tokens";

export function InfoChip({ icon, label, value }) {
  if (!value) return null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        background: "#f9fafb",
        border: `1px solid ${Q.border}`,
        borderRadius: Q.radius,
        minWidth: 0,
      }}
    >
      {icon ? (
        <span style={{ color: Q.muted, fontSize: 16, flexShrink: 0 }}>{icon}</span>
      ) : null}
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 11,
            color: Q.muted,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: 13,
            color: Q.text,
            fontWeight: 500,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
          title={String(value)}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

export function FormActionBar({
  onCancel,
  onBack,
  onPrimary,
  showBack = false,
  primaryLabel = "Save & continue",
  loading = false,
  disabled = false,
  onSecondary,
  secondaryLabel,
  onTertiary,
  tertiaryLabel,
}) {
  return (
    <div
      style={{
        position: "sticky",
        bottom: 0,
        zIndex: 10,
        marginTop: 24,
        marginLeft: -4,
        marginRight: -4,
        padding: "12px 16px",
        background: Q.white,
        borderTop: `1px solid ${Q.border}`,
        boxShadow: "0 -4px 12px rgba(0,0,0,0.04)",
      }}
    >
      <Flex justify="space-between" gap="middle" wrap="wrap">
        <div>
          {showBack ? (
            <Button size="large" onClick={onBack} disabled={loading}>
              Back
            </Button>
          ) : null}
        </div>
        <Flex gap="middle" wrap="wrap">
          <Button size="large" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          {tertiaryLabel && onTertiary ? (
            <Button
              size="large"
              type="default"
              onClick={onTertiary}
              loading={loading}
              disabled={disabled}
            >
              {tertiaryLabel}
            </Button>
          ) : null}
          {secondaryLabel && onSecondary ? (
            <Button
              size="large"
              onClick={onSecondary}
              loading={loading}
              disabled={disabled}
            >
              {secondaryLabel}
            </Button>
          ) : null}
          <Button
            type="primary"
            size="large"
            onClick={onPrimary}
            loading={loading}
            disabled={disabled}
            style={{ background: Q.brand, borderColor: Q.brand }}
          >
            {primaryLabel}
          </Button>
        </Flex>
      </Flex>
    </div>
  );
}

export function InfoChipGrid({ children }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: 12,
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  );
}
