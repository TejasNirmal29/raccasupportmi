import React from "react";
import { Tag } from "antd";
import {
  FileOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  SwapOutlined,
  StopOutlined,
} from "@ant-design/icons";
import { STATUS_CONFIG } from "./tokens";

const ICONS = {
  DRAFT: FileOutlined,
  SENT: CheckCircleOutlined,
  ACCEPTED: CheckCircleOutlined,
  REJECTED: CloseCircleOutlined,
  EXPIRED: ClockCircleOutlined,
  CONVERTED: SwapOutlined,
  CLOSED: StopOutlined,
};

export default function QuotationStatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.DRAFT;
  const Icon = ICONS[status] || FileOutlined;
  return (
    <Tag
      icon={<Icon aria-hidden />}
      style={{
        color: cfg.color,
        background: cfg.bg,
        border: `1px solid ${cfg.color}33`,
        borderRadius: 6,
        fontWeight: 500,
      }}
    >
      {cfg.label}
    </Tag>
  );
}
