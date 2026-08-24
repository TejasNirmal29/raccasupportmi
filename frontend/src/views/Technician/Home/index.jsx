import React, { useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import { NAV_CONFIG, isNavItemVisible } from "@components/NavigationConfig";
import useModulePermission from "@hooks/useModulePermission";
import { useGetMyAttendanceTodayQuery } from "@redux/api/attendanceApi";

export default function ManagerHome() {
  const config = NAV_CONFIG.technician;
  const navigate = useNavigate();
  const { can } = useModulePermission();

  const { data: todayRes } = useGetMyAttendanceTodayQuery(undefined, {
    skip: !can("ATTENDANCE", "view"),
  });
  const onShift = todayRes?.data?.status === "ON_SHIFT";

  const visibleItems = useMemo(() => {
    return config.items.filter((item) =>
      isNavItemVisible(item, { can, isSystemAdmin: false }),
    );
  }, [config.items, can]);

  const handleLogout = useCallback(() => {
    navigate("/auth/logout");
  }, [navigate]);

  return (
    <AppLayout>
      <HomePageShell
        items={visibleItems}
        clockedIn={onShift}
        onLogout={handleLogout}
        role="technician"
      />
    </AppLayout>
  );
}
