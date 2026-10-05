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
  SettingOutlined,
  HomeOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { NAV_CONFIG, isBranchScopedPath, isNavItemVisible } from "@components/NavigationConfig";
import Logo from "@components/Logo";
import useModulePermission from "@hooks/useModulePermission";
import BranchSwitcher from "@components/BranchSwitcher";
import NotificationBell from "@views/Notifications";
import useSessionLogout from "@hooks/useSessionLogout";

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
  const { confirmLogout } = useSessionLogout();

  const isMobile = !screens.md;
  const { can, isSystemAdmin } = useModulePermission();

  const role = location.pathname.startsWith("/super-admin")
    ? "superadmin"
    : "technician";
  const config = NAV_CONFIG[role];
  const drawerItems = (config?.items || []).filter((item) => {
    if (item.key === "end-of-day") return true;
    return isNavItemVisible(item, { can, isSystemAdmin });
  });
  const displayRole = config?.label || "Portal";
  const displayName = user?.name || "User";

  const handleLogout = useCallback(() => {
    confirmLogout(false);
  }, [confirmLogout]);

  const isSuperAdmin = role === "superadmin";
  const showBranchSwitcher = isBranchScopedPath(location.pathname);

  const drawerMenuItems = [
    {
      key: config?.homePath || "/",
      icon: <HomeOutlined />,
      label: "Dashboard",
    },
    ...drawerItems
      .filter((item) => item.path)
      .map((item) => ({
        key: item.path,
        icon: item.icon,
        label: item.label,
      })),
  ];

  const userDropdown = {
    onClick: ({ key }) => {
      if (key === "logout-current") confirmLogout(false);
      if (key === "logout-all") confirmLogout(true);
    },
    items: [
      {
        key: "settings",
        icon: <SettingOutlined />,
        label: "Settings",
        onClick: () =>
          navigate(
            isSuperAdmin ? "/super-admin/settings" : "/technician/settings",
          ),
      },
      { type: "divider" },
      {
        key: "logout",
        icon: <LogoutOutlined />,
        label: "Log out",
        danger: true,
        children: [
          { key: "logout-current", label: "This device only" },
          { key: "logout-all", label: "All devices", danger: true },
        ],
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
          height: "var(--header-height)",
          lineHeight: "var(--header-height)",
        }}
      >
        <Flex
          align="center"
          gap={isMobile ? 8 : 12}
          style={{ cursor: "pointer" }}
          onClick={() => navigate(config?.homePath || "/")}
        >
          <Logo
            size="large"
            variant={isMobile ? "icon" : "full"}
          />
        </Flex>

        <Flex align="center" gap={isMobile ? 10 : 16}>
          <NotificationBell />

          {showBranchSwitcher ? (
            <BranchSwitcher
              style={isMobile ? { minWidth: 110, maxWidth: 130 } : undefined}
            />
          ) : null}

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

        {showBranchSwitcher ? (
          <div style={{ padding: "0 16px 16px" }}>
            <BranchSwitcher style={{ width: "100%", maxWidth: "100%" }} />
          </div>
        ) : null}

        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          style={{ border: "none" }}
          onClick={({ key }) => {
            navigate(key);
            setMobileOpen(false);
          }}
          items={drawerMenuItems}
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
      <div style={{ height: "var(--header-height)" }} />
    </>
  );
};

export default memo(AppHeader);
