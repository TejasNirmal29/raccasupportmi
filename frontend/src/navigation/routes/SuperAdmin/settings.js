import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminSettingsRoutes = [
  {
    path: "/super-admin/settings",
    component: lazy(() => import("@views/SuperAdmin/Settings")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminSettingsRoutes;
