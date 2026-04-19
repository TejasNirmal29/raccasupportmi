import React, { useCallback, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import { NAV_CONFIG } from "@components/NavigationConfig";
export default function SuperAdminHome() {
  const config = NAV_CONFIG.superadmin;
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const isSystemAdmin = useSelector((state) => state.auth.user?.isSystemAdmin);

  // Hide the "super-admin" card from non-system admins
  const visibleItems = useMemo(
    () =>
      config.items.filter(
        (item) => item.key !== "super-admin" || isSystemAdmin,
      ),
    [config.items, isSystemAdmin],
  );

  return (
    <AppLayout>
      <HomePageShell items={visibleItems} role="superadmin" />
    </AppLayout>
  );
}
