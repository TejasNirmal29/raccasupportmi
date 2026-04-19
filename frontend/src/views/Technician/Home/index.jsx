import React, { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import { NAV_CONFIG } from "@components/NavigationConfig";
import AuthAPI from "@redux/features/auth/api";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
export default function ManagerHome() {
  const config = NAV_CONFIG.technician;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const notify = useNotifier();

  const clockedIn = useSelector((state) => state.auth.clockedIn);
  const loading = useSelector((state) => state.auth.loading);

  const handleClockOut = useCallback(async () => {
    try {
      await dispatch(AuthAPI.clockOutTechnician()).unwrap();
      navigate("/auth/logout");
    } catch (error) {
      notify("error", {
        message: "Clock-out failed",
        description: Helpers.errorHandler(error),
      });
    }
  }, [dispatch, navigate]);

  const handleLogout = useCallback(() => {
    navigate("/auth/logout");
  }, [navigate]);

  return (
    <AppLayout>
      <HomePageShell
        items={config.items}
        clockedIn={clockedIn}
        clockOutLoading={loading}
        onClockOut={handleClockOut}
        onLogout={handleLogout}
        role="technician"
      />
    </AppLayout>
  );
}
