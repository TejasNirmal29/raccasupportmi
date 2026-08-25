import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Flex,
  Typography,
  Grid,
  Card,
  Tooltip,
  Modal,
  Input,
  Popover,
  Collapse,
} from "antd";
import {
  ClockCircleOutlined,
  DownOutlined,
  ExclamationCircleOutlined,
  SearchOutlined,
} from "@ant-design/icons";

const { Text, Link } = Typography;
const { useBreakpoint } = Grid;

const BRAND = "var(--primary)";
const GOLD = "var(--gold)";
const STATUS_GREEN = "#10b981";
const STATUS_RED = "#ef4444";

export function HomePageShell({
  items = [],
  categories,
  clockedIn = false,
  clockOutLoading = false,
  onClockOut,
  onLogout,
  role,
}) {
  const [modal, contextHolder] = Modal.useModal();
  const [search, setSearch] = useState("");
  const screens = useBreakpoint();
  const navigate = useNavigate();

  const cols = 4;
  const isMobile = !screens.md;
  const useCategoryNav = Boolean(categories?.length);

  const allCategoryItems = useMemo(() => {
    if (!useCategoryNav) return items;
    return categories.flatMap((cat) => cat.items);
  }, [useCategoryNav, categories, items]);

  const searchableItems = useCategoryNav ? allCategoryItems : items;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return searchableItems;
    return searchableItems.filter((item) => {
      const haystack = [
        item.label,
        item.key,
        item.categoryLabel,
        ...(Array.isArray(item.keywords) ? item.keywords : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchableItems, search]);

  const handleCardClick = (item) => {
    if (item.key === "end-of-day") {
      modal.confirm({
        title: "Logout",
        icon: <ExclamationCircleOutlined />,
        content:
          "Use Attendance to evening clock-out before you leave. Log out of the app now?",
        okText: "Logout",
        okButtonProps: { danger: true },
        cancelText: "Cancel",
        onOk: () => {
          if (onLogout) onLogout();
        },
      });
      return;
    }
    navigate(item.path);
  };

  const showSearchResults = search.trim().length > 0;

  const renderMenuGrid = (menuItems, gridKeyPrefix = "item") => (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gap: isMobile ? 10 : screens.lg ? 24 : 16,
        alignItems: "stretch",
      }}
    >
      {menuItems.map((item) => (
        <MenuCard
          key={`${gridKeyPrefix}-${item.key}`}
          item={item}
          clockedIn={clockedIn}
          clockOutLoading={clockOutLoading}
          onClick={() => handleCardClick(item)}
        />
      ))}
    </div>
  );

  const renderCategoryPopoverContent = (categoryItems) => (
    <div
      style={{
        width: isMobile ? 280 : Math.min(560, 120 * Math.max(categoryItems.length, 3)),
        maxWidth: "92vw",
        padding: "4px 0",
      }}
    >
      {renderMenuGrid(categoryItems, "pop")}
    </div>
  );

  const renderCategoryNav = () => {
    if (isMobile) {
      return (
        <div style={{ width: "100%" }}>
          <Collapse
            accordion
            bordered={false}
            style={{
              background: "transparent",
            }}
            items={categories.map((category) => ({
              key: category.key,
              label: (
                <Text
                  strong
                  style={{
                    fontSize: 15,
                    color: "#1e293b",
                    letterSpacing: "0.01em",
                  }}
                >
                  {category.label}
                </Text>
              ),
              style: {
                marginBottom: 8,
                background: "#fff",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.55)",
              },
              children: renderMenuGrid(category.items, category.key),
            }))}
          />
          <Text
            style={{
              display: "block",
              textAlign: "center",
              marginTop: 12,
              fontSize: 13,
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "rgba(255,255,255,0.85)",
            }}
          >
            Pillar
          </Text>
        </div>
      );
    }

    return (
      <div style={{ width: "100%" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${Math.min(categories.length, 4)}, minmax(0, 1fr))`,
            gap: 12,
            width: "100%",
          }}
        >
          {categories.map((category) => (
            <Popover
              key={category.key}
              trigger="hover"
              placement="bottom"
              mouseEnterDelay={0.12}
              mouseLeaveDelay={0.15}
              content={renderCategoryPopoverContent(category.items)}
              overlayInnerStyle={{
                borderRadius: 16,
                padding: 12,
                boxShadow: "0 12px 40px rgba(0,0,0,0.2)",
              }}
            >
              <button
                type="button"
                className="home-category-word"
                aria-label={`${category.label} pillar`}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  background: "#fff",
                  border: "1px solid rgba(226,232,240,0.95)",
                  borderRadius: 14,
                  cursor: "pointer",
                  padding: screens.lg ? "14px 16px" : "12px 10px",
                  fontSize: screens.lg ? 15 : 13,
                  fontWeight: 600,
                  color: "#1e3a5f",
                  letterSpacing: "0.01em",
                  textAlign: "center",
                  fontFamily: "inherit",
                  boxShadow: "0 6px 18px rgba(15,23,42,0.12)",
                  transition:
                    "background 0.2s, box-shadow 0.2s, transform 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#e8f1fb";
                  e.currentTarget.style.boxShadow =
                    "0 8px 22px rgba(37,99,235,0.18)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#fff";
                  e.currentTarget.style.boxShadow =
                    "0 6px 18px rgba(15,23,42,0.12)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {category.label}
                </span>
                <DownOutlined style={{ fontSize: 11, opacity: 0.65 }} />
              </button>
            </Popover>
          ))}
        </div>
   
      </div>
    );
  };

  const renderMainContent = () => {
    if (showSearchResults) {
      if (filteredItems.length === 0) {
        return (
          <div
            style={{
              textAlign: "center",
              padding: "24px 12px",
              color: "rgba(255,255,255,0.85)",
              fontSize: isMobile ? 13 : 15,
            }}
          >
            No modules match “{search.trim()}”
          </div>
        );
      }
      return renderMenuGrid(filteredItems);
    }

    if (useCategoryNav) {
      return renderCategoryNav();
    }

    if (filteredItems.length === 0) {
      return (
        <div
          style={{
            textAlign: "center",
            padding: "24px 12px",
            color: "rgba(255,255,255,0.85)",
            fontSize: isMobile ? 13 : 15,
          }}
        >
          No modules available
        </div>
      );
    }

    return renderMenuGrid(filteredItems);
  };

  return (
    <Flex
      vertical
      align="center"
      justify="flex-start"
      className="full-height-with-header"
      style={{
        padding: isMobile
          ? "56px var(--space-4, 16px) 80px"
          : "var(--space-6, 32px) var(--space-5, 24px) 88px",
        position: "relative",
        boxSizing: "border-box",
        gap: "var(--space-4, 16px)",
        height: "calc(100dvh - var(--header-height))",
        maxHeight: "calc(100dvh - var(--header-height))",
        overflowY: "auto",
      }}
    >
      {contextHolder}

      {role !== "superadmin" && (
        <div
          style={{
            position: "sticky",
            top: isMobile ? 8 : 12,
            alignSelf: "flex-end",
            display: "flex",
            alignItems: "center",
            gap: 10,
            zIndex: 1,
            flexShrink: 0,
          }}
        >
          <Tooltip
            title={clockedIn ? "On shift (open attendance)" : "Not on shift"}
          >
            <Flex
              align="center"
              gap={6}
              style={{
                background: clockedIn ? "#d1fae5" : "#fee2e2",
                border: `1px solid ${clockedIn ? "#6ee7b7" : "#fca5a5"}`,
                borderRadius: 20,
                padding: isMobile ? "3px 8px" : "4px 10px",
                cursor: "default",
              }}
            >
              <span
                style={{
                  width: isMobile ? 7 : 8,
                  height: isMobile ? 7 : 8,
                  borderRadius: "50%",
                  background: clockedIn ? STATUS_GREEN : STATUS_RED,
                  display: "inline-block",
                  boxShadow: `0 0 0 2px ${clockedIn ? "#a7f3d0" : "#fecaca"}`,
                }}
              />
              <Text
                style={{
                  fontSize: isMobile ? 11 : 12,
                  fontWeight: 600,
                  color: clockedIn ? "#065f46" : "#991b1b",
                }}
              >
                {clockedIn ? "On Shift" : "Off Shift"}
              </Text>
            </Flex>
          </Tooltip>
        </div>
      )}

      <div
        style={{
          width: "100%",
          maxWidth: isMobile ? "100%" : 920,
          marginTop: 0,
          marginBottom: isMobile ? 4 : 8,
          flexShrink: 0,
        }}
      >
        <Input
          allowClear
          size={isMobile ? "middle" : "large"}
          prefix={
            <SearchOutlined style={{ color: "rgba(255,255,255,0.75)" }} />
          }
          placeholder="Search modules across all pillars…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search home modules"
          className="home-search-bar"
          style={{
            width: "100%",
            borderRadius: 999,
            background: "rgba(255,255,255,0.12)",
            border: "1px solid rgba(255,255,255,0.28)",
            color: "#fff",
            boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
        />
      </div>

      <div
        style={{
          width: "100%",
          maxWidth: isMobile ? "100%" : 920,
          margin: isMobile ? "8px auto 24px" : "12px auto 32px",
          boxSizing: "border-box",
        }}
      >
        {renderMainContent()}
      </div>

      <Flex
        justify="space-between"
        align="center"
        wrap="wrap"
        gap={8}
        style={{
          width: "100%",
          maxWidth: isMobile ? "100%" : 920,
          marginTop: "auto",
          paddingTop: 8,
        }}
      >
        <Link
          onClick={() => navigate("/help")}
          style={{
            fontSize: 11,
            color: "rgba(255,255,255,0.88)",
            fontWeight: 700,
            textDecoration: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            padding: "6px 10px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.08)",
            border: "1px solid rgba(255,255,255,0.16)",
          }}
        >
          Help & Guidelines
        </Link>
        <Text style={{ fontSize: 11, color: "rgba(255,255,255,0.65)" }}>
          Powered by{" "}
          <span style={{ fontWeight: 600, color: GOLD }}>Racca Infotech</span>
        </Text>
      </Flex>
    </Flex>
  );
}

function MenuCard({ item, onClick, clockedIn, clockOutLoading }) {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const isCompact = !screens.lg;

  const iconSize = isMobile ? 36 : isCompact ? 48 : 56;

  const isEndOfDay = item.key === "end-of-day";
  const dotColor = clockedIn ? STATUS_GREEN : STATUS_RED;
  const dotGlow = clockedIn ? "#a7f3d0" : "#fecaca";

  return (
    <Card
      hoverable
      className="home-menu-card"
      onClick={onClick}
      style={{
        borderRadius: isMobile ? 12 : 18,
        textAlign: "center",
        border: isEndOfDay
          ? `2px solid ${clockedIn ? STATUS_GREEN : STATUS_RED}33`
          : "none",
        background: "#fff",
        boxShadow: isEndOfDay
          ? `0 8px 22px ${clockedIn ? STATUS_GREEN : STATUS_RED}22`
          : "0 8px 22px rgba(0,0,0,0.12)",
        transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        height: "100%",
        minWidth: 0,
        width: "100%",
        position: "relative",
        opacity: isEndOfDay && clockOutLoading ? 0.7 : 1,
        pointerEvents: isEndOfDay && clockOutLoading ? "none" : "auto",
      }}
      styles={{
        body: {
          padding: isMobile ? "10px 6px" : isCompact ? "16px 10px" : "20px 14px",
          height: "100%",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-start",
        },
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-6px)";
        e.currentTarget.style.boxShadow = isEndOfDay
          ? `0 15px 35px ${clockedIn ? STATUS_GREEN : STATUS_RED}33`
          : "0 15px 35px rgba(0,0,0,0.25)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = isEndOfDay
          ? `0 8px 22px ${clockedIn ? STATUS_GREEN : STATUS_RED}22`
          : "0 8px 22px rgba(0,0,0,0.12)";
      }}
    >
      {isEndOfDay && (
        <Tooltip
          title={
            clockedIn
              ? "Clocked in — click to clock out"
              : "Not clocked in — click to logout"
          }
        >
          <span
            style={{
              position: "absolute",
              top: isMobile ? 6 : 10,
              right: isMobile ? 6 : 10,
              width: isMobile ? 8 : 12,
              height: isMobile ? 8 : 12,
              borderRadius: "50%",
              background: dotColor,
              boxShadow: `0 0 0 3px ${dotGlow}`,
              display: "inline-block",
              cursor: "pointer",
            }}
          />
        </Tooltip>
      )}

      <Flex
        vertical
        align="center"
        justify="center"
        gap={isMobile ? 6 : 12}
        style={{ height: "100%", width: "100%", minWidth: 0 }}
      >
        <Flex
          align="center"
          justify="center"
          style={{
            width: iconSize,
            height: iconSize,
            borderRadius: isMobile ? 10 : 14,
            background: isEndOfDay
              ? clockedIn
                ? STATUS_GREEN
                : STATUS_RED
              : item.color || BRAND,
            fontSize: isMobile ? 16 : isCompact ? 22 : 26,
            color: "#fff",
            flexShrink: 0,
            boxShadow: `0 6px 16px ${
              isEndOfDay
                ? clockedIn
                  ? STATUS_GREEN
                  : STATUS_RED
                : item.color || BRAND
            }44`,
          }}
        >
          {clockOutLoading && isEndOfDay ? (
            <ClockCircleOutlined spin />
          ) : (
            item.icon
          )}
        </Flex>

        <Flex
          vertical
          gap={isMobile ? 0 : 4}
          align="center"
          justify="flex-start"
          style={{
            width: "100%",
            minWidth: 0,
            minHeight: isMobile ? 24 : 32,
          }}
        >
          <Text
            strong
            style={{
              fontSize: isMobile ? 10 : isCompact ? 12 : 14,
              color: "#1a1a1a",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.25,
              width: "100%",
              maxWidth: "100%",
              padding: "0 2px",
              textAlign: "center",
              wordBreak: "break-word",
              hyphens: "auto",
            }}
          >
            {item.label}
          </Text>
          {isEndOfDay ? (
            <Text
              style={{
                fontSize: isMobile ? 9 : 12,
                color: clockedIn ? STATUS_GREEN : STATUS_RED,
                fontWeight: 500,
                lineHeight: 1.2,
                textAlign: "center",
              }}
            >
              {isMobile
                ? clockedIn
                  ? "Clock out"
                  : "Logout"
                : clockedIn
                  ? "Tap to clock out"
                  : "Tap to logout"}
            </Text>
          ) : null}
        </Flex>
      </Flex>
    </Card>
  );
}
