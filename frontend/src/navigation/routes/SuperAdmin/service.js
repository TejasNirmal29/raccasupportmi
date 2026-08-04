import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminServiceRoutes = [
  {
    path: "/super-admin/categories",
    component: lazy(() => import("@views/SuperAdmin/Services")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "SETTINGS",
    moduleAction: "view",
  },
];

export default superAdminServiceRoutes;
