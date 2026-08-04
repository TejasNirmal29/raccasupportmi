import React, { memo, useState, useCallback } from "react";
import {
  Layout,
  Flex,
  Typography,
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Grid,
  Menu,
} from "antd";
import {
  MenuOutlined,
  LogoutOutlined,
  UserOutlined,
  SettingOutlined,
  HomeOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { NAV_CONFIG } from "@components/NavigationConfig";
import Logo from "@components/Logo";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import useModulePermission from "@hooks/useModulePermission";
import BranchSwitcher from "@components/BranchSwitcher";

// CHANGE: was React.lazy(() => import("@views/Notifications"))
// React.lazy causes the bell to suspend and fully remount on every navigation,
// which destroyed the unread count each time the route changed.
// A normal import keeps the component alive for the lifetime of AppHeader.
import NotificationBell from "@views/Notifications";

const { Header } = Layout;
const { Text, Title } = Typography;
const { useBreakpoint } = Grid;

const BRAND = "#701a40";
const GOLD = "#f5b041";

const AppHeader = () => {
  const { user } = useSelector((state) => state.auth);
  const screens = useBreakpoint();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isMobile = !screens.md;
  const headerHeight = isMobile ? 72 : 64;
  const quotationPerms = useQuotationPermissions();
  const { can, isSystemAdmin } = useModulePermission();

  const role = location.pathname.startsWith("/super-admin")
    ? "superadmin"
    : "technician";
  const config = NAV_CONFIG[role];
  const drawerItems = (config?.items || []).filter((item) => {
    if (item.key === "end-of-day") return true;
    if (item.quotationAccessOnly) return quotationPerms.canView;
    if (item.systemAdminOnly && !isSystemAdmin) return false;
    if (item.module && !can(item.module, item.moduleAction || "view")) {
      return false;
    }
    return true;
  });
  const displayRole = config?.label || "Portal";
  const displayName = user?.name || "User";

  const handleLogout = useCallback(() => {
    navigate("/auth/logout");
  }, [navigate]);

  const isSuperAdmin = role === "superadmin";
  const profilePath = isSuperAdmin
    ? "/super-admin/profile"
    : "/technician/profile";

  const userDropdown = {
    items: [
      {
        key: "profile",
        icon: <UserOutlined />,
        label: "Settings",
        onClick: () => navigate(profilePath),
      },
      {
        key: "settings",
        icon: <SettingOutlined />,
        label: "Change Password",
        onClick: () => navigate("/auth/change-password"),
      },
      { type: "divider" },
      {
        key: "logout",
        icon: <LogoutOutlined />,
        label: "Logout",
        danger: true,
        onClick: handleLogout,
      },
    ],
  };

  return (
    <>
      <Header
        className="app-header"
        style={{
          backgroundColor: "#ffffff",
          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
          padding: "0 24px",
          height: headerHeight,
          lineHeight: `${headerHeight}px`,
        }}
      >
        <Flex
          align="center"
          gap={isMobile ? 8 : 12}
          style={{ cursor: "pointer" }}
          onClick={() => navigate(config?.homePath || "/")}
        >
          <Logo
            size={isMobile ? "large" : "large"}
            variant={isMobile ? "icon" : "full"}
          />
        </Flex>

        {/* Right Section */}
        <Flex align="center" gap={isMobile ? 10 : 16}>
          {/* CHANGE: NotificationBell is now a plain import — no Suspense needed,
              no remount on navigation, unread count stays intact */}
          <NotificationBell />

          <BranchSwitcher
            style={isMobile ? { minWidth: 110, maxWidth: 130 } : undefined}
          />

          {screens.md && (
            <Flex vertical align="flex-end" style={{ marginRight: 8 }}>
              <Text
                style={{
                  color: BRAND,
                  fontWeight: 600,
                  fontSize: 14,
                  fontFamily: "Times New Roman, serif",
                }}
              >
                {displayName}
              </Text>
            </Flex>
          )}

          <Dropdown menu={userDropdown} placement="bottomRight">
            <Avatar
              size={isMobile ? 34 : 40}
              style={{
                background: GOLD,
                color: BRAND,
                fontWeight: 800,
                cursor: "pointer",
                border: `2px solid ${BRAND}`,
              }}
            >
              {displayName[0].toUpperCase()}
            </Avatar>
          </Dropdown>

          {!screens.lg && (
            <Button
              type="text"
              icon={
                <MenuOutlined
                  style={{ fontSize: isMobile ? 20 : 22, color: BRAND }}
                />
              }
              onClick={() => setMobileOpen(true)}
            />
          )}
        </Flex>
      </Header>

      {/* Mobile Drawer */}
      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={
          <Text strong style={{ color: BRAND }}>
            Navigation
          </Text>
        }
        placement="left"
        width={280}
        styles={{
          header: { borderBottom: `2px solid ${GOLD}` },
          body: { padding: 0 },
        }}
      >
        <div
          style={{
            padding: "24px 16px",
            background: `linear-gradient(to bottom, ${BRAND}10, transparent)`,
          }}
        >
          <Title level={5} style={{ margin: 0 }}>
            {displayName}
          </Title>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {displayRole}
          </Text>
        </div>

        <div style={{ padding: "0 16px 16px" }}>
          <BranchSwitcher style={{ width: "100%", maxWidth: "100%" }} />
        </div>

        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          style={{ border: "none" }}
          onClick={({ key }) => {
            navigate(key);
            setMobileOpen(false);
          }}
          items={[
            {
              key: config?.homePath || "/",
              icon: <HomeOutlined />,
              label: "Dashboard",
            },
            ...(drawerItems.map((item) => ({
              key: item.path,
              icon: item.icon,
              label: item.label,
            })) || []),
          ]}
        />

        <div style={{ padding: "16px", marginTop: "auto" }}>
          <Button
            danger
            block
            type="primary"
            icon={<LogoutOutlined />}
            onClick={handleLogout}
            style={{
              background: BRAND,
              borderColor: BRAND,
              borderRadius: 8,
              height: 42,
            }}
          >
            Logout
          </Button>
        </div>
      </Drawer>

      {/* Top Spacer */}
      <div style={{ height: headerHeight }} />
    </>
  );
};

export default memo(AppHeader);
