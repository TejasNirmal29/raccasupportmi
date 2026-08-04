import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianPerformanceRoutes = [
  {
    path: "/technician/performance",
    component: lazy(() => import("@views/Technician/Performance")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PERFORMANCE",
    moduleAction: "view",
  },
];

export default technicianPerformanceRoutes;
