import React, { useCallback, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import { NAV_CONFIG } from "@components/NavigationConfig";
import AuthAPI from "@redux/features/auth/api";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission from "@hooks/useModulePermission";
import { getClockLocation } from "@utils/geolocation";

export default function ManagerHome() {
  const config = NAV_CONFIG.technician;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const notify = useNotifier();
  const { can } = useModulePermission();

  const clockedIn = useSelector((state) => state.auth.clockedIn);
  const loading = useSelector((state) => state.auth.loading);

  const visibleItems = useMemo(() => {
    return config.items.filter((item) => {
      if (item.key === "end-of-day" || item.alwaysShow) return true;
      if (item.module && !can(item.module, item.moduleAction || "view")) {
        return false;
      }
      return true;
    });
  }, [config.items, can]);

  const handleClockOut = useCallback(async () => {
    try {
      const location = await getClockLocation();
      await dispatch(AuthAPI.clockOutTechnician({ location })).unwrap();
      navigate("/auth/logout");
    } catch (error) {
      notify("error", {
        message: "Clock-out failed",
        description: error?.message || Helpers.errorHandler(error),
      });
    }
  }, [dispatch, navigate, notify]);

  const handleLogout = useCallback(() => {
    navigate("/auth/logout");
  }, [navigate]);

  return (
    <AppLayout>
      <HomePageShell
        items={visibleItems}
        clockedIn={clockedIn}
        clockOutLoading={loading}
        onClockOut={handleClockOut}
        onLogout={handleLogout}
        role="technician"
      />
    </AppLayout>
  );
}
