import React, { Suspense, lazy, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, Empty, Flex, Select, Spin, Typography } from "antd";
import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  ClockCircleOutlined,
  FileProtectOutlined,
  IdcardOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  SafetyOutlined,
  SettingOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { MODULE } from "@hooks/useModulePermission";

const { Text, Title } = Typography;

export function isSettingsItemVisible(item, { can, isSystemAdmin }) {
  if (item.systemAdminOnly) return Boolean(isSystemAdmin);
  if (item.module) {
    if (item.module === MODULE.AUDIT && isSystemAdmin) return true;
    return can(item.module, item.moduleAction || "view");
  }
  return true;
}

export const SUPER_ADMIN_SETTINGS_GROUPS = [
  {
    id: "people",
    title: "People & organization",
    subtitle: "Staff, branches, departments, and administrators",
    items: [
      {
        key: "technicians",
        title: "Technicians / Employees",
        desc: "Current staff directory, onboarding and retirement forms",
        path: "/super-admin/technicians",
        color: "#d97706",
        icon: <IdcardOutlined />,
        module: MODULE.TECHNICIANS,
        moduleAction: "view",
        panel: "technicians",
      },
      {
        key: "branches",
        title: "Branches",
        desc: "Branch master list and defaults",
        path: "/super-admin/branches",
        color: "#1a3a70",
        icon: <BankOutlined />,
        module: MODULE.BRANCHES,
        moduleAction: "view",
        panel: "branches",
      },
      {
        key: "departments",
        title: "Departments",
        desc: "Department master list",
        path: "/super-admin/departments",
        color: "#4338ca",
        icon: <ApartmentOutlined />,
        module: MODULE.DEPARTMENTS,
        moduleAction: "view",
        panel: "departments",
      },
      {
        key: "super-admin",
        title: "Super Admin",
        desc: "System administrators and access levels",
        path: "/super-admin/admins",
        color: "#1e1b4b",
        icon: <UserOutlined />,
        systemAdminOnly: true,
        panel: "admins",
      },
    ],
  },
  {
    id: "masters",
    title: "Masters",
    subtitle: "Catalog and category masters",
    items: [
      {
        key: "categories",
        title: "Categories",
        desc: "Product, issue, job, and customer category masters",
        path: "/super-admin/categories",
        color: "#0ea5e9",
        icon: <AppstoreOutlined />,
        module: MODULE.SETTINGS,
        moduleAction: "view",
        panel: "categories",
      },
    ],
  },
  {
    id: "access",
    title: "Access & documents",
    subtitle: "Roles, permissions, quotes, vendor POs, and delivery challans",
    items: [
      {
        key: "roles",
        title: "Roles & permissions",
        desc: "Role groups, module access, and who can do what",
        path: "/super-admin/roles",
        color: "#be185d",
        icon: <SafetyOutlined />,
        module: MODULE.ROLES,
        moduleAction: "view",
        panel: "roles",
      },
      {
        key: "quotation-settings",
        title: "Quotation settings",
        desc: "Company details, GST, letterhead, banks, and PDF defaults",
        path: "/super-admin/quotations/settings",
        color: "#7c3aed",
        icon: <FileProtectOutlined />,
        systemAdminOnly: true,
        panel: "quotation-settings",
      },
      {
        key: "vendor-po-settings",
        title: "Vendor PO / Terms & Conditions",
        desc: "Default General terms and category presets for Vendor Purchase Orders",
        path: "/super-admin/purchase-orders/settings",
        color: "#0284c7",
        icon: <FileProtectOutlined />,
        module: MODULE.PURCHASE_ORDERS,
        moduleAction: "edit",
        panel: "vendor-po-settings",
      },
      {
        key: "delivery-challan-settings",
        title: "Delivery Challan settings",
        desc: "PDF letterhead, default remark, warranty, and authorised signatory",
        path: "/super-admin/delivery-challans/settings",
        color: "#c2410c",
        icon: <FileProtectOutlined />,
        module: MODULE.DELIVERY_CHALLANS,
        moduleAction: "view",
        panel: "delivery-challan-settings",
      },
      {
        key: "attendance-settings",
        title: "Attendance settings",
        desc: "Auto clock-out time when a technician forgets to clock out",
        path: "/super-admin/attendance/settings",
        color: "#701a40",
        icon: <ClockCircleOutlined />,
        module: MODULE.ATTENDANCE,
        moduleAction: "view",
        panel: "attendance-settings",
      },
      {
        key: "audit",
        title: "Audit",
        desc: "Append-only action history for the platform",
        path: "/super-admin/audit-trail",
        color: "#7c3aed",
        icon: <AuditOutlined />,
        module: MODULE.AUDIT,
        moduleAction: "view",
        panel: "audit",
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
        panel: "admin-profile",
      },
      {
        key: "password",
        title: "Change password",
        desc: "Update the password you use to sign in",
        path: "/auth/change-password",
        color: "#b45309",
        icon: <LockOutlined />,
        panel: "password",
      },
      {
        key: "mfa",
        title: "Authenticator MFA",
        desc: "Two-factor login and backup codes",
        path: "/auth/mfa",
        color: "#4338ca",
        icon: <SafetyCertificateOutlined />,
        panel: "mfa",
      },
      {
        key: "sessions",
        title: "Device sessions",
        desc: "Sign out from this device or every device",
        path: "/auth/sessions",
        color: "#be123c",
        icon: <LockOutlined />,
        panel: "sessions",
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
        panel: "tech-profile",
      },
      {
        key: "password",
        title: "Change password",
        desc: "Update the password you use to sign in",
        path: "/auth/change-password",
        color: "#b45309",
        icon: <LockOutlined />,
        panel: "password",
      },
      {
        key: "mfa",
        title: "Authenticator MFA",
        desc: "Two-factor login and backup codes",
        path: "/auth/mfa",
        color: "#4338ca",
        icon: <SafetyCertificateOutlined />,
        panel: "mfa",
      },
      {
        key: "sessions",
        title: "Device sessions",
        desc: "Sign out from this device or every device",
        path: "/auth/sessions",
        color: "#be123c",
        icon: <LockOutlined />,
        panel: "sessions",
      },
    ],
  },
];

const PANEL_COMPONENTS = {
  technicians: lazy(() => import("@views/SuperAdmin/Technicians")),
  branches: lazy(() => import("@views/SuperAdmin/Branches")),
  departments: lazy(() => import("@views/SuperAdmin/Departments")),
  admins: lazy(() => import("@views/SuperAdmin/Admin")),
  roles: lazy(() => import("@views/SuperAdmin/Roles")),
  categories: lazy(() => import("@views/SuperAdmin/Services")),
  audit: lazy(() => import("@views/SuperAdmin/AuditTrail")),
  "quotation-settings": lazy(
    () => import("@views/SuperAdmin/Quotations/QuotationSettings"),
  ),
  "vendor-po-settings": lazy(
    () => import("@views/SuperAdmin/PurchaseOrders/Settings"),
  ),
  "delivery-challan-settings": lazy(
    () => import("@views/SuperAdmin/DeliveryChallans/Settings"),
  ),
  "attendance-settings": lazy(
    () => import("@views/SuperAdmin/Attendance/Settings"),
  ),
  "admin-profile": lazy(() => import("@views/SuperAdmin/Admin/EditAdmin")),
  "tech-profile": lazy(() => import("@views/Technician/ProfileUpdate")),
  password: lazy(() => import("@views/Auth/ChangePassword")),
  mfa: lazy(() => import("@views/Auth/MfaSettings")),
  sessions: lazy(() => import("@views/Auth/SessionSettings")),
};

function PanelFallback() {
  return (
    <Flex justify="center" style={{ padding: "48px 0" }}>
      <Spin />
    </Flex>
  );
}

function SelectedModulePanel({ item }) {
  if (!item?.panel) {
    return (
      <Empty description="This module has no settings panel configured." />
    );
  }

  const Panel = PANEL_COMPONENTS[item.panel];
  if (!Panel) {
    return <Empty description="Settings panel not found." />;
  }

  return (
    <Suspense fallback={<PanelFallback />}>
      <Panel embedded />
    </Suspense>
  );
}

export default function SettingsHub({
  groups,
  brand = "#1a3a70",
  can,
  isSystemAdmin,
}) {
  const [searchParams, setSearchParams] = useSearchParams();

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

  const flatItems = useMemo(
    () => visibleGroups.flatMap((group) => group.items),
    [visibleGroups],
  );

  const selectedKey = searchParams.get("module") || undefined;
  const selectedItem = flatItems.find((item) => item.key === selectedKey);

  useEffect(() => {
    if (!selectedKey) return;
    if (flatItems.some((item) => item.key === selectedKey)) return;
    const next = new URLSearchParams(searchParams);
    next.delete("module");
    setSearchParams(next, { replace: true });
  }, [selectedKey, flatItems, searchParams, setSearchParams]);

  const selectOptions = useMemo(
    () =>
      flatItems.map((item) => ({
        value: item.key,
        label: item.title,
      })),
    [flatItems],
  );

  const onModuleChange = (value) => {
    const next = new URLSearchParams();
    if (value) next.set("module", value);
    setSearchParams(next, { replace: true });
  };

  if (!visibleGroups.length) {
    return (
      <Text type="secondary">No settings are available for your account.</Text>
    );
  }

  return (
    <Flex vertical gap={16}>
      <Card
        styles={{ body: { padding: 16 } }}
        style={{
          borderRadius: 12,
          border: "1px solid #e5e7eb",
        }}
      >
        <Flex vertical gap={8} style={{ maxWidth: 440 }}>
          <Text strong style={{ color: "#111827" }}>
            Module
          </Text>
          <Select
            showSearch
            allowClear
            placeholder="Select a module to configure"
            optionFilterProp="label"
            value={selectedItem?.key}
            onChange={onModuleChange}
            options={selectOptions}
            size="large"
            style={{ width: "100%" }}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            Only settings for the selected module are shown below.
          </Text>
        </Flex>
      </Card>

      {selectedItem ? (
        <Card
          styles={{ body: { padding: 16 } }}
          style={{
            borderRadius: 12,
            border: "1px solid #e5e7eb",
          }}
          title={
            <Flex align="center" gap={10}>
              <Flex
                align="center"
                justify="center"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: selectedItem.color || brand,
                  color: "#fff",
                  fontSize: 16,
                  flexShrink: 0,
                }}
              >
                {selectedItem.icon || <SettingOutlined />}
              </Flex>
              <div>
                <Title level={5} style={{ margin: 0 }}>
                  {selectedItem.title}
                </Title>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {selectedItem.desc}
                </Text>
              </div>
            </Flex>
          }
        >
          <SelectedModulePanel item={selectedItem} />
        </Card>
      ) : (
        <Card
          styles={{ body: { padding: 40 } }}
          style={{
            borderRadius: 12,
            border: "1px dashed #d1d5db",
            background: "#fafafa",
          }}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Select a module above to view and edit its settings"
          />
        </Card>
      )}
    </Flex>
  );
}
