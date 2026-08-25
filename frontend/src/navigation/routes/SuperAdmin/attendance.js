import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const attendanceRoutes = [
  {
    path: "/super-admin/attendance/me",
    component: lazy(() => import("@views/SuperAdmin/Attendance/My")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "ATTENDANCE",
    moduleAction: "view",
  },
  {
    path: "/super-admin/attendance",
    component: lazy(() => import("@views/SuperAdmin/Attendance")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "ATTENDANCE",
    moduleAction: "view",
  },
  {
    path: "/super-admin/attendance/settings",
    component: lazy(() => import("@views/SuperAdmin/Attendance/Settings")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "ATTENDANCE",
    moduleAction: "view",
  },
];

export default attendanceRoutes;
