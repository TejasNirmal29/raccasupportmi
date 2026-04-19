import { lazy } from "react";
import Constants from "@constants";

const superAdminReminderRoutes = [
  {
    path: "/super-admin/reminders",
    component: lazy(() => import("@views/SuperAdmin/Reminder")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  
];

export default superAdminReminderRoutes;
