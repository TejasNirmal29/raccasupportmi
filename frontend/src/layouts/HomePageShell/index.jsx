import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  Collapse,
  Empty,
  Flex,
  Grid,
  Input,
  Modal,
  Popover,
  Space,
  Tag,
  Tooltip,
  Typography,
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
  onLogout,
  role,
}) {
  const [modal, contextHolder] = Modal.useModal();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [openPillar, setOpenPillar] = useState(null);
  const [activeCollapse, setActiveCollapse] = useState([]);
  const screens = useBreakpoint();
  const navigate = useNavigate();

  const isMobile = !screens.md;
  const useCategoryNav = Boolean(categories?.length);
  const classic = role === "technician";
  const shellClass = `full-height-with-header home-shell${
    classic ? " home-shell--classic" : ""
  }`;

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput), 180);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (searchInput) {
        setSearchInput("");
        setSearch("");
      }
      setOpenPillar(null);
      setActiveCollapse([]);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchInput]);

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

  useEffect(() => {
    if (!isMobile) setActiveCollapse([]);
  }, [isMobile]);

  const handleCardClick = useCallback(
    (item) => {
      setOpenPillar(null);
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
    },
    [modal, navigate, onLogout],
  );

  const showSearchResults = search.trim().length > 0;

  useEffect(() => {
    if (showSearchResults) {
      setOpenPillar(null);
      setActiveCollapse([]);
    }
  }, [showSearchResults]);

  const openFirstSearchResult = useCallback(() => {
    if (!showSearchResults || filteredItems.length === 0) return;
    handleCardClick(filteredItems[0]);
  }, [showSearchResults, filteredItems, handleCardClick]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    setSearch("");
  }, []);

  const onCollapseChange = useCallback((keys) => {
    const next = Array.isArray(keys) ? keys : keys ? [keys] : [];
    setActiveCollapse(next);
    if (!next.length) return;
    const targetId = `home-pillar-${next[0]}`;
    // Wait for destroyOnHidden panel mount, then scroll
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        document
          .getElementById(targetId)
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 40);
    });
  }, []);

  const isLg = Boolean(screens.lg);

  const renderMenuGrid = useCallback(
    (menuItems, gridKeyPrefix = "item", { compact = false } = {}) => {
      const count = menuItems.length;
      const desktopCols = Math.min(4, Math.max(count || 1, 1));
      const className = compact
        ? "home-pillar-popover-grid"
        : "home-menu-grid";

      return (
        <div
          className={className}
          style={
            compact && !isMobile
              ? {
                  gridTemplateColumns: `repeat(${desktopCols}, minmax(0, 1fr))`,
                }
              : showSearchResults && !isMobile
                ? {
                    gridTemplateColumns: `repeat(${desktopCols}, minmax(0, 1fr))`,
                  }
                : undefined
          }
        >
          {menuItems.map((item) => (
            <MenuCard
              key={`${gridKeyPrefix}-${item.key}`}
              item={item}
              clockedIn={clockedIn}
              clockOutLoading={clockOutLoading}
              onClick={handleCardClick}
              compact={compact}
              solid={classic}
              isMobile={isMobile}
              isLg={isLg}
            />
          ))}
        </div>
      );
    },
    [
      isMobile,
      isLg,
      showSearchResults,
      clockedIn,
      clockOutLoading,
      handleCardClick,
      classic,
    ],
  );

  const renderCategoryPopoverContent = useCallback(
    (categoryItems) => {
      const count = categoryItems.length;
      const popCols = Math.min(4, Math.max(count || 1, 1));
      const tile = 116;
      const gap = 12;
      const pad = 4;
      const width = popCols * tile + (popCols - 1) * gap + pad * 2;

      return (
        <div
          className="home-pillar-popover-body"
          style={{
            width,
            maxWidth: "92vw",
          }}
        >
          {renderMenuGrid(categoryItems, "pop", { compact: true })}
        </div>
      );
    },
    [renderMenuGrid],
  );

  const collapseItems = useMemo(() => {
    if (!categories?.length) return [];
    return categories.map((category) => ({
      key: category.key,
      className: "home-pillar-collapse-panel",
      label: (
        <Flex align="center" justify="space-between" gap={8}>
          <Text
            strong
            className="home-pillar-collapse-label"
            style={{ fontSize: 15 }}
          >
            {category.label}
          </Text>
          <Badge
            count={category.items?.length ?? 0}
            showZero
            className="home-pillar-collapse-badge"
            color={classic ? "#64748b" : undefined}
          />
        </Flex>
      ),
      children: (
        <div id={`home-pillar-${category.key}`}>
          {renderMenuGrid(category.items, category.key, {
            compact: !classic,
          })}
        </div>
      ),
    }));
  }, [categories, classic, renderMenuGrid]);

  const renderCategoryNav = () => {
    if (isMobile) {
      return (
        <Space direction="vertical" size={10} style={{ width: "100%" }}>
          <Text className="home-stage-hint">Tap a pillar to open modules</Text>
          <Collapse
            accordion
            bordered={false}
            className="home-pillar-collapse"
            activeKey={activeCollapse}
            onChange={onCollapseChange}
            destroyOnHidden
            items={collapseItems}
          />
        </Space>
      );
    }

    return (
      <Space direction="vertical" size={10} style={{ width: "100%" }}>
        <Text className="home-stage-hint">
          Hover or click a pillar to open modules
        </Text>
        <div
          className="home-pillar-row"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${Math.min(categories.length, 4)}, minmax(0, 1fr))`,
            gap: 14,
            width: "100%",
          }}
        >
          {categories.map((category) => (
            <Popover
              key={category.key}
              trigger={["hover", "click"]}
              placement="bottom"
              mouseEnterDelay={0.08}
              mouseLeaveDelay={0.22}
              arrow={{ pointAtCenter: true }}
              destroyOnHidden
              open={
                openPillar === null ? undefined : openPillar === category.key
              }
              onOpenChange={(open) => {
                setOpenPillar(open ? category.key : null);
              }}
              content={renderCategoryPopoverContent(category.items)}
              overlayClassName="home-pillar-popover"
            >
              <Button
                type="default"
                block
                className="home-category-word"
                aria-label={`${category.label} — ${category.items?.length ?? 0} modules`}
                size={screens.lg ? "large" : "middle"}
              >
                <span className="home-category-word__label">
                  {category.label}
                </span>
                <Badge
                  count={category.items?.length ?? 0}
                  showZero
                  color="#94a3b8"
                  className="home-pillar-badge"
                />
                <DownOutlined className="home-category-word__chevron" />
              </Button>
            </Popover>
          ))}
        </div>
      </Space>
    );
  };

  const renderMainContent = () => {
    if (showSearchResults) {
      if (filteredItems.length === 0) {
        return (
          <div className="home-empty-state">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <Space direction="vertical" size={4}>
                  <Text className="home-empty-state__title">
                    No modules match “{search.trim()}”
                  </Text>
                  <Text className="home-empty-state__sub">
                    Try another keyword, or clear search to browse pillars.
                  </Text>
                </Space>
              }
            >
              <Button
                type="default"
                className="home-empty-state__btn"
                onClick={clearSearch}
              >
                Clear search
              </Button>
            </Empty>
          </div>
        );
      }
      return (
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Space size={8} wrap>
            <Tag className="home-result-tag">
              {filteredItems.length} result
              {filteredItems.length === 1 ? "" : "s"}
            </Tag>
            <Text className="home-stage-hint">Press Enter to open the first</Text>
          </Space>
          {renderMenuGrid(filteredItems)}
        </Space>
      );
    }

    if (useCategoryNav) {
      return renderCategoryNav();
    }

    if (filteredItems.length === 0) {
      return (
        <div className="home-empty-state">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Space direction="vertical" size={4}>
                <Text className="home-empty-state__title">
                  No modules available
                </Text>
                <Text className="home-empty-state__sub">
                  Ask an admin if you need access to more areas.
                </Text>
              </Space>
            }
          />
        </div>
      );
    }

    return renderMenuGrid(filteredItems);
  };

  return (
    <Flex
      vertical
      align="center"
      className={shellClass}
      style={{
        padding: isMobile
          ? "16px var(--space-4, 16px) 20px"
          : "20px var(--space-5, 24px) 24px",
        position: "relative",
        boxSizing: "border-box",
        minHeight: "calc(100dvh - var(--header-height))",
        height: "auto",
        overflowX: "hidden",
      }}
    >
      {contextHolder}

      {role !== "superadmin" && (
        <div className="home-shift-wrap">
          <Tooltip
            title={clockedIn ? "On shift (open attendance)" : "Not on shift"}
          >
            <Tag
              className="home-shift-chip"
              color={clockedIn ? "success" : "error"}
            >
              {clockedIn ? "On Shift" : "Off Shift"}
            </Tag>
          </Tooltip>
        </div>
      )}

      <Flex
        vertical
        gap={isMobile ? 14 : 18}
        className="home-shell-stage"
        style={{
          width: "100%",
          maxWidth: isMobile ? "100%" : 920,
          justifyContent: "flex-start",
          paddingTop: isMobile ? 40 : 72,
          paddingBottom: isMobile ? 8 : 12,
          boxSizing: "border-box",
          flex: "0 0 auto",
        }}
      >
        <Input
          allowClear
          size={isMobile ? "middle" : "large"}
          prefix={
            <SearchOutlined
              style={{
                color: classic ? "#64748b" : "rgba(255,255,255,0.8)",
              }}
            />
          }
          suffix={
            !showSearchResults ? (
              <Text className="home-search-count">
                {searchableItems.length}
              </Text>
            ) : null
          }
          placeholder="Search modules (name or keyword)…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onPressEnter={openFirstSearchResult}
          aria-label="Search home modules"
          className="home-search-bar"
          style={{ width: "100%", borderRadius: 999 }}
        />

        {renderMainContent()}
      </Flex>

      <div className="home-shell-footer" aria-label="Page footer">
        <Link
          onClick={() => navigate("/help")}
          className="home-help-chip home-shell-footer__left"
        >
          Help & Guidelines
        </Link>
        <Text className="home-shell-footer__right">
          Powered by{" "}
          <span style={{ fontWeight: 600, color: GOLD }}>Racca Infotech</span>
        </Text>
      </div>
    </Flex>
  );
}

const MenuCard = memo(function MenuCard({
  item,
  onClick,
  clockedIn,
  clockOutLoading,
  compact = false,
  solid = false,
  isMobile = false,
  isLg = true,
}) {
  const isCompact = compact || !isLg;
  const iconSize = compact
    ? isMobile
      ? 36
      : 40
    : isMobile
      ? 36
      : isCompact
        ? 48
        : 56;

  const isEndOfDay = item.key === "end-of-day";
  const accent = isEndOfDay
    ? clockedIn
      ? STATUS_GREEN
      : STATUS_RED
    : item.color || BRAND;
  const dotColor = clockedIn ? STATUS_GREEN : STATUS_RED;
  const dotGlow = clockedIn ? "#a7f3d0" : "#fecaca";

  const handleClick = useCallback(() => {
    onClick?.(item);
  }, [onClick, item]);

  const onKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleClick();
      }
    },
    [handleClick],
  );

  return (
    <Card
      hoverable
      tabIndex={0}
      role="button"
      aria-label={item.label}
      className={`home-menu-card${solid ? " home-menu-card--solid" : ""}${
        isEndOfDay ? " home-menu-card--eod" : ""
      }${compact ? " home-menu-card--tile" : ""}`}
      onClick={handleClick}
      onKeyDown={onKeyDown}
      style={{
        borderRadius: compact ? 20 : isMobile ? 14 : 18,
        textAlign: "center",
        height: compact ? undefined : "100%",
        minWidth: 0,
        width: "100%",
        position: "relative",
        cursor: "pointer",
        opacity: isEndOfDay && clockOutLoading ? 0.7 : 1,
        pointerEvents: isEndOfDay && clockOutLoading ? "none" : "auto",
        ["--home-card-accent"]: accent,
        ["--home-icon-accent"]: accent,
      }}
      styles={{
        body: {
          padding: compact
            ? isMobile
              ? "12px 8px"
              : "14px 10px"
            : isMobile
              ? "14px 12px"
              : isCompact
                ? "18px 14px"
                : "20px 16px",
          height: "100%",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        },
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
          <Badge
            color={dotColor}
            style={{
              position: "absolute",
              top: compact || isMobile ? 8 : 12,
              right: compact || isMobile ? 8 : 12,
              boxShadow: `0 0 0 3px ${dotGlow}`,
            }}
          />
        </Tooltip>
      )}

      <Flex
        vertical
        align="center"
        justify="center"
        gap={compact ? 10 : isMobile ? 12 : 14}
        style={{ height: "100%", width: "100%", minWidth: 0 }}
      >
        <Flex
          align="center"
          justify="center"
          className="home-menu-icon"
          style={{
            width: iconSize,
            height: iconSize,
            borderRadius: compact ? 12 : isMobile ? 10 : 14,
            fontSize: compact
              ? isMobile
                ? 16
                : 18
              : isMobile
                ? 16
                : isCompact
                  ? 22
                  : 26,
            color: "#fff",
            flexShrink: 0,
          }}
        >
          {clockOutLoading && isEndOfDay ? (
            <ClockCircleOutlined spin />
          ) : (
            item.icon
          )}
        </Flex>

        <Text
          strong
          className="home-menu-label"
          style={{
            fontSize: compact
              ? 11
              : isMobile
                ? 11
                : isCompact
                  ? 12
                  : 14,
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
            minHeight: compact ? 28 : isMobile ? 26 : 32,
          }}
        >
          {item.label}
        </Text>
        {isEndOfDay ? (
          <Text
            type={clockedIn ? "success" : "danger"}
            style={{
              fontSize: isMobile ? 9 : 11,
              fontWeight: 500,
              lineHeight: 1.2,
              textAlign: "center",
            }}
          >
            {isMobile || compact
              ? clockedIn
                ? "Clock out"
                : "Logout"
              : clockedIn
                ? "Tap to clock out"
                : "Tap to logout"}
          </Text>
        ) : null}
      </Flex>
    </Card>
  );
});
