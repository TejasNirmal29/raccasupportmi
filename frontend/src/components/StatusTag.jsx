import React from "react";
import { Tag } from "antd";

const DEFAULT_STATUS_COLORS = {
  PENDING: "gold",
  APPROVED: "success",
  REJECTED: "error",
  CANCELLED: "default",
  OPEN: "processing",
  CLOSED: "default",
  IN_PROGRESS: "blue",
  DRAFT: "default",
  SENT: "processing",
  ACCEPTED: "success",
};

/**
 * Shared status chip. Pass `colors` to extend/override defaults.
 */
function StatusTag({
  status,
  label,
  colors = DEFAULT_STATUS_COLORS,
  ...rest
}) {
  if (!status) return null;
  const color = colors[status] ?? "default";
  return (
    <Tag color={color} style={{ borderRadius: 20, fontWeight: 600 }} {...rest}>
      {label ?? status}
    </Tag>
  );
}

export default StatusTag;
