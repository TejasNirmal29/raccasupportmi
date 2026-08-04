import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminReminderRoutes = [
  {
    path: "/super-admin/reminders",
    component: lazy(() => import("@views/SuperAdmin/Reminder")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "REMINDERS",
    moduleAction: "view",
  },
];

export default superAdminReminderRoutes;
