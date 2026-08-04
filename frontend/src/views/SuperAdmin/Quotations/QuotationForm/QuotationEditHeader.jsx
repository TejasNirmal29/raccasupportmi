import React from "react";
import { Descriptions, Tag } from "antd";
import { Q, STATUS_CONFIG } from "../design/tokens";
import { formatQuotationDate } from "../quotationUtils";

export default function QuotationEditHeader({ quotation }) {
  if (!quotation) return null;

  const statusCfg = STATUS_CONFIG[quotation.status] || {
    color: Q.muted,
    bg: Q.bg,
    label: quotation.status,
  };

  return (
    <Descriptions
      bordered
      size="small"
      column={{ xs: 1, sm: 2, md: 4 }}
      style={{
        marginBottom: 20,
        background: Q.white,
        borderRadius: Q.radius,
        overflow: "hidden",
      }}
    >
      <Descriptions.Item label="Quote no.">
        <strong>{quotation.quoteNo}</strong>
      </Descriptions.Item>
      <Descriptions.Item label="Status">
        <Tag
          style={{
            color: statusCfg.color,
            background: statusCfg.bg,
            border: "none",
            margin: 0,
          }}
        >
          {statusCfg.label}
        </Tag>
      </Descriptions.Item>
      <Descriptions.Item label="Customer">
        {quotation.customer?.companyName || "—"}
      </Descriptions.Item>
      <Descriptions.Item label="Created">
        {formatQuotationDate(quotation.createdAt)}
      </Descriptions.Item>
    </Descriptions>
  );
}
