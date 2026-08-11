import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, Col, Flex, Row, Typography } from "antd";
import {
  AppstoreOutlined,
  FileProtectOutlined,
  LockOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { MODULE } from "@hooks/useModulePermission";

const { Text, Title } = Typography;

export function isSettingsItemVisible(item, { can, isSystemAdmin }) {
  if (item.systemAdminOnly) return Boolean(isSystemAdmin);
  if (item.module) return can(item.module, item.moduleAction || "view");
  return true;
}

export const SUPER_ADMIN_SETTINGS_GROUPS = [
  {
    id: "organization",
    title: "Access & catalog",
    subtitle: "Roles, permissions, and service categories",
    items: [
      {
        key: "roles",
        title: "Roles & permissions",
        desc: "Role groups, module access, and who can do what",
        path: "/super-admin/roles",
        color: "#1a3a70",
        icon: <TeamOutlined />,
        module: MODULE.ROLES,
        moduleAction: "view",
      },
      {
        key: "categories",
        title: "Categories",
        desc: "Product, issue, job, and customer category masters",
        path: "/super-admin/categories",
        color: "#0ea5e9",
        icon: <AppstoreOutlined />,
        module: MODULE.SETTINGS,
        moduleAction: "view",
      },
    ],
  },
  {
    id: "documents",
    title: "Documents & company",
    subtitle: "Letterhead, GST, banks, and PDF defaults",
    items: [
      {
        key: "quotation-settings",
        title: "Quotation settings",
        desc: "Company details, GST, letterhead, banks, and PDF defaults",
        path: "/super-admin/quotations/settings",
        color: "#7c3aed",
        icon: <FileProtectOutlined />,
        systemAdminOnly: true,
      },
    ],
  },
  {
    id: "account",
    title: "Your account",
    subtitle: "Personal profile and sign-in security",
    items: [
      {
        key: "profile",
        title: "My profile",
        desc: "Name, contact, and your admin record",
        path: "/super-admin/profile",
        color: "#0f766e",
        icon: <UserOutlined />,
      },
      {
        key: "password",
        title: "Change password",
        desc: "Update the password you use to sign in",
        path: "/auth/change-password",
        color: "#b45309",
        icon: <LockOutlined />,
      },
      {
        key: "mfa",
        title: "Authenticator MFA",
        desc: "Two-factor login and backup codes",
        path: "/auth/mfa",
        color: "#4338ca",
        icon: <SafetyCertificateOutlined />,
      },
    ],
  },
];

export const TECHNICIAN_SETTINGS_GROUPS = [
  {
    id: "account",
    title: "Your account",
    subtitle: "Profile and sign-in security",
    items: [
      {
        key: "profile",
        title: "My profile",
        desc: "Name, contact, and field details",
        path: "/technician/profile",
        color: "#0f766e",
        icon: <UserOutlined />,
      },
      {
        key: "password",
        title: "Change password",
        desc: "Update the password you use to sign in",
        path: "/auth/change-password",
        color: "#b45309",
        icon: <LockOutlined />,
      },
      {
        key: "mfa",
        title: "Authenticator MFA",
        desc: "Two-factor login and backup codes",
        path: "/auth/mfa",
        color: "#4338ca",
        icon: <SafetyCertificateOutlined />,
      },
    ],
  },
];

function ModuleCard({ item, brand }) {
  const navigate = useNavigate();
  return (
    <Card
      hoverable
      onClick={() => navigate(item.path)}
      styles={{ body: { padding: 16 } }}
      style={{
        borderRadius: 14,
        height: "100%",
        border: "1px solid #e5e7eb",
        boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        cursor: "pointer",
      }}
    >
      <Flex vertical gap={12} style={{ height: "100%" }}>
        <Flex align="center" gap={12}>
          <Flex
            align="center"
            justify="center"
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: item.color || brand,
              color: "#fff",
              fontSize: 20,
              flexShrink: 0,
            }}
          >
            {item.icon || <SettingOutlined />}
          </Flex>
          <div style={{ minWidth: 0 }}>
            <Text strong style={{ display: "block", fontSize: 14, color: "#111827" }}>
              {item.title}
            </Text>
            <Text type="secondary" style={{ fontSize: 12, lineHeight: 1.45 }}>
              {item.desc}
            </Text>
          </div>
        </Flex>
        <Flex align="center" gap={4} style={{ marginTop: "auto", color: brand }}>
          <Text style={{ fontSize: 12, fontWeight: 600, color: brand }}>
            Configure settings
          </Text>
          <RightOutlined style={{ fontSize: 10 }} />
        </Flex>
      </Flex>
    </Card>
  );
}

export default function SettingsHub({
  groups,
  brand = "#1a3a70",
  can,
  isSystemAdmin,
}) {
  const visibleGroups = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) =>
            isSettingsItemVisible(item, { can, isSystemAdmin }),
          ),
        }))
        .filter((group) => group.items.length > 0),
    [groups, can, isSystemAdmin],
  );

  if (!visibleGroups.length) {
    return (
      <Text type="secondary">No settings are available for your account.</Text>
    );
  }

  return (
    <Flex vertical gap={28}>
      {visibleGroups.map((group) => (
        <div key={group.id}>
          <Title level={5} style={{ margin: 0, color: "#111827" }}>
            {group.title}
          </Title>
          {group.subtitle && (
            <Text type="secondary" style={{ fontSize: 13, display: "block", marginBottom: 12 }}>
              {group.subtitle}
            </Text>
          )}
          <Row gutter={[14, 14]}>
            {group.items.map((item) => (
              <Col xs={24} sm={12} xl={8} key={item.key}>
                <ModuleCard item={item} brand={brand} />
              </Col>
            ))}
          </Row>
        </div>
      ))}
    </Flex>
  );
}
