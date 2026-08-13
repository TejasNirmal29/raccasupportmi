import React, { useMemo } from "react";
import { Tabs } from "antd";
import {
  LinkOutlined,
  TeamOutlined,
  UserDeleteOutlined,
} from "@ant-design/icons";
import { useSearchParams } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import CurrentEmployeesTab from "./tabs/CurrentEmployeesTab";
import FormLinkTab from "./tabs/FormLinkTab";

const TAB_KEYS = ["current", "onboarding", "retirement"];

export default function TechnicianList({ embedded = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TAB_KEYS.includes(searchParams.get("tab"))
    ? searchParams.get("tab")
    : "current";

  const items = useMemo(
    () => [
      {
        key: "current",
        label: (
          <span>
            <TeamOutlined /> Current Employees
          </span>
        ),
        children: <CurrentEmployeesTab />,
      },
      {
        key: "onboarding",
        label: (
          <span>
            <LinkOutlined /> Onboarding form link
          </span>
        ),
        children: <FormLinkTab kind="ONBOARDING" />,
      },
      {
        key: "retirement",
        label: (
          <span>
            <UserDeleteOutlined /> Retirement form link
          </span>
        ),
        children: <FormLinkTab kind="RETIREMENT" />,
      },
    ],
    [],
  );

  const body = (
    <Tabs
      activeKey={tab}
      onChange={(key) => {
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (key === "current") next.delete("tab");
          else next.set("tab", key);
          return next;
        });
      }}
      type="line"
      size="middle"
      items={items}
      destroyInactiveTabPane={false}
      style={{
        background: "#fff",
        borderRadius: 12,
        padding: embedded ? "0 0 8px" : "0 16px 16px",
      }}
      tabBarStyle={{ marginBottom: 20, paddingTop: 4 }}
    />
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Technicians / Employees"
        subtitle="Current staff directory, plus shareable onboarding and retirement forms"
        backPath="/super-admin/home"
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
