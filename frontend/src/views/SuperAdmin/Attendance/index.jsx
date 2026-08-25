import React, { useMemo } from "react";
import { Tabs } from "antd";
import { ClockCircleOutlined, TeamOutlined } from "@ant-design/icons";
import { Navigate, useSearchParams } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import MyAttendanceClock from "@views/shared/MyAttendanceClock";
import TeamAttendanceReport from "./TeamReport";

const TAB_KEYS = ["me", "team"];

export default function AttendanceHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useModulePermission();
  const canView = can(MODULE.ATTENDANCE, "view");

  const requested = searchParams.get("tab");
  const tab = TAB_KEYS.includes(requested) ? requested : "me";

  const items = useMemo(
    () => [
      {
        key: "me",
        label: (
          <span>
            <ClockCircleOutlined /> My Attendance
          </span>
        ),
        children: <MyAttendanceClock embedded />,
      },
      {
        key: "team",
        label: (
          <span>
            <TeamOutlined /> Team Attendance
          </span>
        ),
        children: <TeamAttendanceReport />,
      },
    ],
    [],
  );

  if (!canView) {
    return <Navigate to="/super-admin/home" replace />;
  }

  return (
    <AppLayout>
      <PageShell
        title="Attendance"
        subtitle="Clock in/out for yourself, or review the team attendance report"
        roleTag="HR"
        backPath="/super-admin/home"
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
