import React from "react";
import { Card, Divider, Flex, Tag, Typography } from "antd";
import { formatQuotationCurrency } from "../quotationUtils";
import { Q } from "../design/tokens";

const { Text, Title } = Typography;

function Row({ label, value, bold = false }) {
  return (
    <Flex justify="space-between" align="baseline" gap={16}>
      <Text
        type={bold ? undefined : "secondary"}
        style={{ fontWeight: bold ? 600 : 400, fontSize: bold ? 15 : 13 }}
      >
        {label}
      </Text>
      <Text style={{ fontWeight: bold ? 700 : 500, fontSize: bold ? 16 : 13 }}>
        {formatQuotationCurrency(value)}
      </Text>
    </Flex>
  );
}

export default function PricingSummary({
  totals,
  isInterState,
  sticky = false,
  gstEnabled = true,
}) {
  const safe = totals || {
    subtotal: 0,
    discountTotal: 0,
    taxableAmount: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    taxTotal: 0,
    grandTotal: 0,
  };

  return (
    <Card
      bordered={false}
      title={
        <Flex justify="space-between" align="center" gap={8} wrap="wrap">
          <span>Pricing summary</span>
          {gstEnabled ? (
            <Tag color={isInterState ? "blue" : "green"}>
              {isInterState ? "IGST (inter-state)" : "CGST + SGST (intra-state)"}
            </Tag>
          ) : (
            <Tag>Non-GST</Tag>
          )}
        </Flex>
      }
      style={{
        borderRadius: Q.radius,
        border: `1px solid ${Q.border}`,
        boxShadow: Q.shadow,
        ...(sticky ? { position: "sticky", top: 16 } : {}),
      }}
      styles={{
        header: {
          borderBottom: `1px solid ${Q.border}`,
          fontWeight: 600,
        },
      }}
    >
      <Flex vertical gap={10}>
        {gstEnabled ? (
          <>
            <Row label="Subtotal" value={safe.subtotal} />
            {safe.discountTotal > 0 && (
              <Row label="Discount" value={safe.discountTotal} />
            )}
            <Row label="Taxable amount" value={safe.taxableAmount} />
            {isInterState ? (
              <Row label="IGST (est.)" value={safe.igst} />
            ) : (
              <>
                <Row label="CGST (est.)" value={safe.cgst} />
                <Row label="SGST (est.)" value={safe.sgst} />
              </>
            )}
            <Row label="Total tax (est.)" value={safe.taxTotal} />
            <Divider style={{ margin: "4px 0" }} />
            <Flex justify="space-between" align="baseline">
              <Title level={5} style={{ margin: 0, color: Q.brand }}>
                Grand Total
              </Title>
              <Title level={5} style={{ margin: 0, color: Q.brand }}>
                {formatQuotationCurrency(safe.grandTotal)}
              </Title>
            </Flex>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Same state as company → CGST+SGST; different state → IGST. Place of
              supply is the bill-to state. Final amounts lock on save.
            </Text>
          </>
        ) : (
          <>
            {safe.discountTotal > 0 && (
              <>
                <Row label="Subtotal" value={safe.subtotal} />
                <Row label="Discount" value={safe.discountTotal} />
                <Divider style={{ margin: "4px 0" }} />
              </>
            )}
            <Flex justify="space-between" align="baseline">
              <Title level={5} style={{ margin: 0, color: Q.brand }}>
                Total
              </Title>
              <Title level={5} style={{ margin: 0, color: Q.brand }}>
                {formatQuotationCurrency(safe.grandTotal)}
              </Title>
            </Flex>
            <Text type="secondary" style={{ fontSize: 12 }}>
              GST is disabled. No tax is calculated or shown.
            </Text>
          </>
        )}
      </Flex>
    </Card>
  );
}
