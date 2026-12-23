import React from "react";
import { Card, Col, Form, Row, Typography } from "antd";
import {
  formatQuotationCurrency,
  formatQuotationDate,
  QUOTATION_DATE_FORMAT,
} from "../quotationUtils";
import { InfoChip, InfoChipGrid } from "./formUi";
import PricingSummary from "./PricingSummary";
import { Q } from "../design/tokens";

const { Text, Title } = Typography;

export default function ReviewStep({
  customer,
  totals,
  buybackTotal = 0,
  isInterState,
  gstEnabled = true,
}) {
  const status = Form.useWatch("status");
  const issueDate = Form.useWatch("issueDate");
  const validUntil = Form.useWatch("validUntil");
  const lineItems = Form.useWatch("lineItems") ?? [];
  const fromName = Form.useWatch("fromName");
  const fromTitle = Form.useWatch("fromTitle");
  const fromPhone = Form.useWatch("fromPhone");
  const fromEmail = Form.useWatch("fromEmail");
  const notes = Form.useWatch("notes");
  const billingCompanyName = Form.useWatch("billingCompanyName");
  const billingCity = Form.useWatch("billingCity");
  const billingState = Form.useWatch("billingState");

  const productCount = lineItems.filter((item) => item?.description?.trim()).length;

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={16}>
        <Card
          bordered={false}
          style={{
            borderRadius: Q.radius,
            border: `1px solid ${Q.border}`,
            marginBottom: 16,
          }}
        >
          <Title level={5} style={{ marginTop: 0, marginBottom: 16 }}>
            Review quotation
          </Title>
          <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
            Confirm details below, then save to finish.
          </Text>
          <InfoChipGrid>
            <InfoChip
              label="Customer"
              value={customer?.companyName || billingCompanyName || "—"}
            />
            <InfoChip label="Status" value={status || "—"} />
            <InfoChip
              label="Issue date"
              value={
                issueDate?.format
                  ? issueDate.format(QUOTATION_DATE_FORMAT)
                  : formatQuotationDate(issueDate)
              }
            />
            <InfoChip
              label="Valid until"
              value={
                validUntil?.format
                  ? validUntil.format(QUOTATION_DATE_FORMAT)
                  : formatQuotationDate(validUntil)
              }
            />
            <InfoChip
              label="Billing location"
              value={[billingCity, billingState].filter(Boolean).join(", ") || "—"}
            />
            <InfoChip label="Products" value={`${productCount} line(s)`} />
            <InfoChip
              label="Grand total"
              value={formatQuotationCurrency(totals?.grandTotal)}
            />
            <InfoChip
              label="From"
              value={
                [fromName, fromTitle].filter(Boolean).join(" · ") || "—"
              }
            />
            <InfoChip
              label="Contact"
              value={[fromPhone, fromEmail].filter(Boolean).join(" · ") || "—"}
            />
            <InfoChip label="Subject" value={notes?.trim() || "—"} />
          </InfoChipGrid>
        </Card>
      </Col>
      <Col xs={24} lg={8}>
        <PricingSummary
          totals={totals}
          buybackTotal={buybackTotal}
          isInterState={isInterState}
          gstEnabled={gstEnabled}
          sticky
        />
      </Col>
    </Row>
  );
}
