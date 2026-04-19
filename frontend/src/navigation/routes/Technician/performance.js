import { lazy } from "react";
import Constants from "@constants";

const technicianPerformanceRoutes = [
  {
    path: "/technician/performance",
    component: lazy(() => import("@views/Technician/Performance")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
];

export default technicianPerformanceRoutes;
