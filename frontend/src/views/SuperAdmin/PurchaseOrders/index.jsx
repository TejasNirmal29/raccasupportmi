import React, { useMemo } from "react";
import { Button, Tabs } from "antd";
import {
  FileDoneOutlined,
  PlusOutlined,
  ShoppingCartOutlined,
} from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import PageActionBar from "@components/PageActionBar";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import CustomerPoList from "@views/SuperAdmin/CustomerPos/List";
import VendorPoList from "@views/SuperAdmin/PurchaseOrders/List";

const BRAND = "#701a40";
const TAB_KEYS = ["customer", "vendor"];

export default function PurchaseOrdersHub() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useModulePermission();

  const canViewCustomer = can(MODULE.CUSTOMER_POS, "view");
  const canViewVendor = can(MODULE.PURCHASE_ORDERS, "view");
  const canCreateCustomer = can(MODULE.CUSTOMER_POS, "create");
  const canCreateVendor = can(MODULE.PURCHASE_ORDERS, "create");

  const availableTabs = useMemo(() => {
    const tabs = [];
    if (canViewCustomer) tabs.push("customer");
    if (canViewVendor) tabs.push("vendor");
    return tabs;
  }, [canViewCustomer, canViewVendor]);

  const requested = searchParams.get("tab");
  const tab = availableTabs.includes(requested)
    ? requested
    : availableTabs[0] || "customer";

  const items = useMemo(() => {
    const list = [];
    if (canViewCustomer) {
      list.push({
        key: "customer",
        label: (
          <span>
            <FileDoneOutlined /> Customer PO
          </span>
        ),
        children: <CustomerPoList embedded />,
      });
    }
    if (canViewVendor) {
      list.push({
        key: "vendor",
        label: (
          <span>
            <ShoppingCartOutlined /> Vendor PO
          </span>
        ),
        children: <VendorPoList embedded />,
      });
    }
    return list;
  }, [canViewCustomer, canViewVendor]);

  const addButton =
    tab === "customer" && canCreateCustomer ? (
      <Button
        type="primary"
        icon={<PlusOutlined />}
        style={{ background: BRAND, borderRadius: 8 }}
        onClick={() => navigate("/super-admin/customer-pos/new")}
      >
        Add Customer PO
      </Button>
    ) : tab === "vendor" && canCreateVendor ? (
      <Button
        type="primary"
        icon={<PlusOutlined />}
        style={{ background: BRAND, borderRadius: 8 }}
        onClick={() => navigate("/super-admin/purchase-orders/new")}
      >
        Add Vendor PO
      </Button>
    ) : null;

  return (
    <AppLayout>
      <PageShell
        title="Purchase Orders"
        subtitle="Customer POs and vendor purchase orders"
        roleTag="Purchasing"
        backPath="/super-admin/home"
        extra={addButton ? <PageActionBar>{addButton}</PageActionBar> : null}
      >
        <Tabs
          activeKey={tab}
          onChange={(key) => {
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.set("tab", key);
                return next;
              },
              { replace: true },
            );
          }}
          type="line"
          size="middle"
          items={items}
          destroyInactiveTabPane={false}
          style={{
            background: "#fff",
            borderRadius: 12,
            padding: "0 16px 16px",
          }}
          tabBarStyle={{ marginBottom: 20, paddingTop: 4 }}
        />
      </PageShell>
    </AppLayout>
  );
}
