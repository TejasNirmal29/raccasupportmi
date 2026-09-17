import React from "react";
import { Empty, Result, Spin, Button } from "antd";
import { useNavigate } from "react-router-dom";

const BRAND = "var(--brand, #701a40)";

export function PageLoading({ tip = "Loading…" }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        minHeight: 240,
        padding: "var(--space-6, 32px)",
      }}
    >
      <Spin size="large" tip={tip} />
    </div>
  );
}

export function PageEmpty({
  title = "No data",
  description = "Nothing to show yet.",
  actionLabel,
  onAction,
}) {
  return (
    <div style={{ padding: "var(--space-6, 32px) var(--space-4, 16px)" }}>
      <Empty
        description={
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{title}</div>
            <div style={{ color: "var(--text-muted, #6b7280)" }}>
              {description}
            </div>
          </div>
        }
      >
        {actionLabel && onAction ? (
          <Button
            type="primary"
            onClick={onAction}
            style={{ background: BRAND, border: "none" }}
          >
            {actionLabel}
          </Button>
        ) : null}
      </Empty>
    </div>
  );
}

export function PageError({
  status = "error",
  title = "Something went wrong",
  subTitle = "Please try again or go back home.",
  homePath = "/super-admin/home",
  actionLabel = "Back to home",
}) {
  const navigate = useNavigate();
  return (
    <div style={{ padding: "var(--space-6, 32px)" }}>
      <Result
        status={status}
        title={title}
        subTitle={subTitle}
        extra={
          <Button type="primary" onClick={() => navigate(homePath)}>
            {actionLabel}
          </Button>
        }
      />
    </div>
  );
}

export function PageNotFound({
  title = "Not found",
  subTitle = "This record does not exist or you do not have access.",
  backLabel = "Go back",
  onBack,
}) {
  const navigate = useNavigate();
  return (
    <div style={{ padding: "var(--space-6, 32px)" }}>
      <Result
        status="404"
        title={title}
        subTitle={subTitle}
        extra={
          <Button
            type="primary"
            onClick={() => (onBack ? onBack() : navigate(-1))}
          >
            {backLabel}
          </Button>
        }
      />
    </div>
  );
}
