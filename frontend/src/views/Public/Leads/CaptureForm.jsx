import React, { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  Alert,
  Button,
  Col,
  Form,
  Input,
  Result,
  Row,
  Tag,
  Typography,
} from "antd";
import FormShell from "@views/Public/HrForms/FormShell";
import {
  useGetPublicLeadFormQuery,
  useSubmitPublicLeadMutation,
} from "@redux/api/leadApi";
import {
  contactPhoneRules,
  normalizeContactPhone,
} from "@helpers/phone";

const { Text, Paragraph } = Typography;

const PLATFORM_COLORS = {
  Instagram: "#E1306C",
  Facebook: "#1877F2",
  LinkedIn: "#0A66C2",
  WhatsApp: "#25D366",
  "Google Maps": "#EA4335",
  "Google Ads": "#FBBC04",
  "Twitter / X": "#111827",
  Threads: "#111827",
  Website: "#0284c7",
  Email: "#7c3aed",
  YouTube: "#FF0000",
  Referral: "#0d9488",
  Other: "#64748b",
  Manual: "#64748b",
};

export default function LeadCaptureForm() {
  const { campaign, platform } = useParams();
  const [searchParams] = useSearchParams();
  const [form] = Form.useForm();
  const [done, setDone] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const { data, isFetching, error } = useGetPublicLeadFormQuery(
    { campaign, platform },
    { skip: !campaign || !platform },
  );
  const [submitLead, { isLoading }] = useSubmitPublicLeadMutation();

  const meta = data?.data ?? data;
  const platformLabel = meta?.platformLabel || platform;
  const platformColor = PLATFORM_COLORS[platformLabel] || "#0284c7";

  const errorMessage =
    error?.messages?.[0] ||
    error?.message ||
    error?.data?.message ||
    (error ? "This lead link is unavailable." : null);

  const utm = useMemo(
    () => ({
      utmSource: searchParams.get("utm_source") || undefined,
      utmMedium: searchParams.get("utm_medium") || undefined,
      utmCampaign: searchParams.get("utm_campaign") || undefined,
      utmContent: searchParams.get("utm_content") || undefined,
      utmTerm: searchParams.get("utm_term") || undefined,
    }),
    [searchParams],
  );

  const onFinish = async (values) => {
    setSubmitError(null);
    const { website, ...rest } = values;
    try {
      await submitLead({
        campaign,
        platform,
        body: {
          ...rest,
          website: website || undefined,
          phone: normalizeContactPhone(values.phone),
          ...utm,
        },
      }).unwrap();
      setDone(true);
      form.resetFields();
    } catch (err) {
      setSubmitError(
        err?.messages?.[0] ||
          err?.message ||
          err?.data?.message ||
          "Could not submit. Please try again.",
      );
    }
  };

  if (done) {
    return (
      <FormShell title="Thank you" subtitle="We received your details.">
        <Result
          status="success"
          title="Enquiry submitted"
          subTitle="Our team will contact you shortly on the phone or email you shared."
        />
      </FormShell>
    );
  }

  return (
    <FormShell
      title={meta?.campaign?.name || "Get in touch"}
      subtitle="Tell us how to reach you — it only takes a minute."
      brandingDataUrl={meta?.brandingDataUrl}
      loading={isFetching}
      error={errorMessage}
    >
      <div style={{ textAlign: "center", marginBottom: 16 }}>
        <Tag
          style={{
            margin: 0,
            borderRadius: 999,
            padding: "2px 12px",
            color: platformColor,
            borderColor: `${platformColor}44`,
            background: `${platformColor}12`,
          }}
        >
          Via {platformLabel}
        </Tag>
      </div>

      {submitError ? (
        <Alert
          type="error"
          showIcon
          closable
          style={{ marginBottom: 16, borderRadius: 10 }}
          message={submitError}
          onClose={() => setSubmitError(null)}
        />
      ) : null}

      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        requiredMark
        size="large"
        scrollToFirstError
      >
        <Paragraph
          type="secondary"
          style={{ marginTop: 0, marginBottom: 12, fontSize: 13 }}
        >
          Fields marked with <Text type="danger">*</Text> are required
        </Paragraph>

        {/* Honeypot — hidden from users; bots often fill it */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "-10000px",
            top: "auto",
            width: 1,
            height: 1,
            overflow: "hidden",
          }}
        >
          <Form.Item name="website" label="Website">
            <Input tabIndex={-1} autoComplete="off" />
          </Form.Item>
        </div>

        <Form.Item
          name="companyName"
          label="Company name"
          rules={[
            { required: true, whitespace: true, message: "Company name is required" },
          ]}
        >
          <Input placeholder="Company / organization" maxLength={200} />
        </Form.Item>

        <Form.Item
          name="contactName"
          label="Your name"
          rules={[
            { required: true, whitespace: true, message: "Your name is required" },
          ]}
        >
          <Input placeholder="Full name" maxLength={120} />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="email"
              label="Email"
              rules={[
                { required: true, message: "Email is required" },
                { type: "email", message: "Enter a valid email" },
              ]}
            >
              <Input type="email" placeholder="you@company.com" maxLength={120} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="phone"
              label="Phone"
              rules={contactPhoneRules(true)}
              normalize={(v) => String(v ?? "").replace(/[^\d+\s().-]/g, "").slice(0, 32)}
              extra="Include country code if outside India (e.g. +1…)"
            >
              <Input
                placeholder="+91 98765 43210"
                inputMode="tel"
                autoComplete="tel"
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="city"
          label="City"
          rules={[
            { required: true, whitespace: true, message: "City is required" },
          ]}
        >
          <Input placeholder="City" maxLength={100} />
        </Form.Item>

        <Paragraph
          type="secondary"
          style={{ marginTop: 8, marginBottom: 12, fontSize: 13 }}
        >
          Optional details
        </Paragraph>

        <Form.Item name="address" label="Address">
          <Input.TextArea
            rows={2}
            maxLength={500}
            placeholder="Street / area (optional)"
            showCount
          />
        </Form.Item>

        <Form.Item name="notes" label="How can we help?">
          <Input.TextArea
            rows={3}
            maxLength={2000}
            placeholder="Brief message (optional)"
            showCount
          />
        </Form.Item>

        <Button
          type="primary"
          htmlType="submit"
          block
          loading={isLoading}
          size="large"
          style={{
            height: 48,
            borderRadius: 10,
            fontWeight: 600,
            background: "#0284c7",
            borderColor: "#0284c7",
          }}
        >
          Submit enquiry
        </Button>
        <Text
          type="secondary"
          style={{
            display: "block",
            marginTop: 12,
            fontSize: 12,
            textAlign: "center",
            lineHeight: 1.5,
          }}
        >
          By submitting you agree to be contacted about this enquiry.
        </Text>
      </Form>
    </FormShell>
  );
}
