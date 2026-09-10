import React from "react";
import {
  Button,
  Card,
  Flex,
  Modal,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CopyOutlined,
  ExportOutlined,
  FacebookOutlined,
  FormOutlined,
  GlobalOutlined,
  GoogleOutlined,
  InstagramOutlined,
  LinkedinOutlined,
  WhatsAppOutlined,
  XOutlined,
} from "@ant-design/icons";
import { useNotifier } from "@components/NotificationProvider";
import { LEAD_PLATFORM_LABELS, PUBLIC_PLATFORM_SLUGS } from "./leadConstants";

const { Text, Paragraph } = Typography;

export const LEADS_ACCENT = "#0284c7";

const PLATFORM_META = {
  instagram: { color: "#E1306C", icon: <InstagramOutlined /> },
  facebook: { color: "#1877F2", icon: <FacebookOutlined /> },
  linkedin: { color: "#0A66C2", icon: <LinkedinOutlined /> },
  whatsapp: { color: "#25D366", icon: <WhatsAppOutlined /> },
  "google-maps": { color: "#EA4335", icon: <GoogleOutlined /> },
  "google-ads": { color: "#FBBC04", icon: <GoogleOutlined /> },
  twitter: { color: "#111827", icon: <XOutlined /> },
  threads: { color: "#111827", icon: <GlobalOutlined /> },
  website: { color: "#0284c7", icon: <GlobalOutlined /> },
  email: { color: "#7c3aed", icon: <FormOutlined /> },
  youtube: { color: "#FF0000", icon: <GlobalOutlined /> },
  referral: { color: "#0d9488", icon: <FormOutlined /> },
  other: { color: "#64748b", icon: <GlobalOutlined /> },
  manual: { color: "#64748b", icon: <FormOutlined /> },
  MANUAL: { color: "#64748b", icon: <FormOutlined /> },
};

export function platformLabelFromSlug(slug) {
  const key = String(slug || "")
    .replace(/-/g, "_")
    .toUpperCase();
  return (
    LEAD_PLATFORM_LABELS[key] ||
    String(slug || "")
      .split("-")
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(" ")
  );
}

export function platformMeta(slugOrEnum) {
  const raw = String(slugOrEnum || "");
  const slug = raw.includes("_")
    ? raw.toLowerCase().replace(/_/g, "-")
    : raw.toLowerCase();
  return (
    PLATFORM_META[slug] ||
    PLATFORM_META[raw] || {
      color: "#64748b",
      icon: <GlobalOutlined />,
    }
  );
}

export function publicLeadUrl(origin, campaignSlug, platformSlug) {
  return `${origin}/l/${campaignSlug}/${platformSlug}`;
}

export function useCopyLink() {
  const notify = useNotifier();
  return async (text, successMessage = "Link copied") => {
    try {
      await navigator.clipboard.writeText(text);
      notify("success", { message: successMessage });
      return true;
    } catch {
      notify("error", { message: "Could not copy — select the link manually" });
      return false;
    }
  };
}

export function PlatformChip({ platform, slug }) {
  const label = platform
    ? LEAD_PLATFORM_LABELS[platform] || platform
    : platformLabelFromSlug(slug);
  const meta = platformMeta(slug || platform);
  return (
    <Tag
      icon={meta.icon}
      style={{
        margin: 0,
        color: meta.color,
        borderColor: `${meta.color}33`,
        background: `${meta.color}12`,
      }}
    >
      {label}
    </Tag>
  );
}

export function ShareLinksModal({ campaign, open, onClose, origin }) {
  const copyText = useCopyLink();
  if (!campaign) return null;

  return (
    <Modal
      title={null}
      open={open}
      onCancel={onClose}
      footer={null}
      width={680}
      destroyOnClose
      styles={{ body: { paddingTop: 8 } }}
    >
      <Flex vertical gap={4} style={{ marginBottom: 16 }}>
        <Text strong style={{ fontSize: 18 }}>
          Share links — {campaign.name}
        </Text>
        <Text type="secondary">
          Post one link per platform. Submissions land in Leads tagged
          automatically.
        </Text>
        {origin.includes("localhost") || origin.includes("127.0.0.1") ? (
          <Text type="warning" style={{ fontSize: 12 }}>
            Sharing from local — set VITE_PUBLIC_APP_ORIGIN to your live CRM URL
            before copying production links.
          </Text>
        ) : null}
        <Text type="secondary" style={{ fontSize: 12 }}>
          Pattern:{" "}
          <Text code>
            /l/{campaign.slug}/instagram
          </Text>
        </Text>
      </Flex>

      <Flex vertical gap={10}>
        {PUBLIC_PLATFORM_SLUGS.map((slug) => {
          const url = publicLeadUrl(origin, campaign.slug, slug);
          const meta = platformMeta(slug);
          return (
            <Card
              key={slug}
              size="small"
              styles={{
                body: {
                  padding: "12px 14px",
                  borderLeft: `3px solid ${meta.color}`,
                },
              }}
            >
              <Flex justify="space-between" align="center" gap={12} wrap="wrap">
                <Flex align="center" gap={10} style={{ minWidth: 0, flex: 1 }}>
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: `${meta.color}14`,
                      color: meta.color,
                      fontSize: 18,
                      flexShrink: 0,
                    }}
                  >
                    {meta.icon}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <Text strong>{platformLabelFromSlug(slug)}</Text>
                    <Paragraph
                      style={{ margin: 0, fontSize: 12, color: "#64748b" }}
                      ellipsis={{ tooltip: url }}
                      copyable={{ text: url }}
                    >
                      {url}
                    </Paragraph>
                  </div>
                </Flex>
                <Space>
                  <Tooltip title="Preview form">
                    <Button
                      icon={<ExportOutlined />}
                      onClick={() => window.open(url, "_blank", "noopener")}
                    >
                      Open
                    </Button>
                  </Tooltip>
                  <Button
                    type="primary"
                    icon={<CopyOutlined />}
                    style={{ background: LEADS_ACCENT, borderColor: LEADS_ACCENT }}
                    onClick={() => copyText(url)}
                  >
                    Copy
                  </Button>
                </Space>
              </Flex>
            </Card>
          );
        })}
      </Flex>
    </Modal>
  );
}
