import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminReportRoutes = [
  {
    path: "/super-admin/performance",
    component: lazy(() => import("@views/SuperAdmin/ReportsAndPerformance")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PERFORMANCE",
    moduleAction: "view",
  },
];

export default superAdminReportRoutes;
