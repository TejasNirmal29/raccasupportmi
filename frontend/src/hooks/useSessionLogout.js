import { Modal } from "antd";
import { LogoutOutlined } from "@ant-design/icons";
import { createElement } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import authSlice from "@redux/features/auth/slice";
import {
  useLogoutAllSessionsMutation,
  useLogoutCurrentSessionMutation,
} from "@redux/api/authApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

export default function useSessionLogout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const notify = useNotifier();
  const role = useSelector((state) => state.auth?.user?.role);
  const [logoutCurrent, { isLoading: isLoggingOutCurrent }] =
    useLogoutCurrentSessionMutation();
  const [logoutAll, { isLoading: isLoggingOutAll }] =
    useLogoutAllSessionsMutation();

  const executeLogout = async (allDevices) => {
    try {
      await (allDevices ? logoutAll() : logoutCurrent()).unwrap();
      dispatch(authSlice.actions.logout());
      navigate(
        role === "TECHNICIAN"
          ? "/auth/technician-login"
          : "/auth/admin-login",
        { replace: true },
      );
    } catch (error) {
      notify("error", {
        message: "Could not end session",
        description: Helpers.errorHandler(error),
      });
      throw error;
    }
  };

  const confirmLogout = (allDevices) => {
    Modal.confirm({
      title: allDevices ? "Log out all devices?" : "Log out this device?",
      content: allDevices
        ? "This ends every signed-in session for your account, including this one. You will need to sign in again on all devices."
        : "This ends only the current browser or app session. Your other devices will stay signed in.",
      icon: createElement(LogoutOutlined),
      okText: allDevices ? "Log out all devices" : "Log out this device",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: () => executeLogout(allDevices),
    });
  };

  return {
    confirmLogout,
    isLoggingOutCurrent,
    isLoggingOutAll,
    isLoggingOut: isLoggingOutCurrent || isLoggingOutAll,
  };
}
