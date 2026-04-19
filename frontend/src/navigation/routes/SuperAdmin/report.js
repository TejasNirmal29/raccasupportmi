import { lazy } from "react";
import Constants from "@constants";

const superAdminReportRoutes = [
  {
    path: "/super-admin/performance",
    component: lazy(() => import("@views/SuperAdmin/ReportsAndPerformance")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  
];

export default superAdminReportRoutes;
