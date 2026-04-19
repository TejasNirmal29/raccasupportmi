import { lazy } from "react";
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
