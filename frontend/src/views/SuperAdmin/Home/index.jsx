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

  const user = useSelector((state) => state.auth.user);
  const isSystemAdmin = user?.isSystemAdmin;
  const level = user?.superAdminLevel;
  console.log("User Info:", { isSystemAdmin, level });
  const visibleItems = useMemo(() => {
    return config.items.filter((item) => {
      // Hide super-admin card
      if (item.key === "super-admin" && !isSystemAdmin) {
        return false;
      }

      if (item.systemAdminOnly && !isSystemAdmin) {
        return false;
      }

      //  Hide expense tab for non LEVEL_1
      if (item.key === "expenses" && level !== "LEVEL_1") {
        return false;
      }

      return true;
    });
  }, [config.items, isSystemAdmin, level]);

  return (
    <AppLayout>
      <HomePageShell items={visibleItems} role="superadmin" />
    </AppLayout>
  );
}
