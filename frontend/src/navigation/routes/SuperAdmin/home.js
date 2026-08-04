import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminHomeRoutes = [
  {
    path: "/super-admin/home",
    component: lazy(() => import("@views/SuperAdmin/Home")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  
];

export default superAdminHomeRoutes;
