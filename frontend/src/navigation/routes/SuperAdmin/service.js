import { lazy } from "react";
import Constants from "@constants";

const superAdminServiceRoutes = [
  {
    path: "/super-admin/categories",
    component: lazy(() => import("@views/SuperAdmin/Services")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminServiceRoutes;
