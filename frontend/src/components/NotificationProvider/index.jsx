import React, { createContext, useContext, useEffect } from "react";
import { notification } from "antd";
import { bindUndoNotificationApi } from "@utils/undoToast";

const NotificationContext = createContext();

const NotificationProvider = ({ children }) => {
  const [api, contextHolder] = notification.useNotification({
    placement: "topRight",
    maxCount: 4,
  });

  // Separate stack for undo snackbars at the bottom (always visible).
  const [undoApi, undoHolder] = notification.useNotification({
    placement: "bottom",
    maxCount: 1,
    duration: 10,
  });

  useEffect(() => {
    bindUndoNotificationApi(undoApi);
    return () => bindUndoNotificationApi(null);
  }, [undoApi]);

  const notify = (type, { message, description, duration }) => {
    api[type]({
      message,
      description,
      duration: duration ?? 4.5,
    });
  };

  return (
    <NotificationContext.Provider value={{ notify }}>
      {contextHolder}
      {undoHolder}
      {children}
    </NotificationContext.Provider>
  );
};

export default NotificationProvider;
export const useNotifier = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifier must be used within a NotificationProvider");
  }
  return context.notify;
};
