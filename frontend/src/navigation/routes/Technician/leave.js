import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianLeaveRoutes = [
  {
    path: "/technician/leave",
    component: lazy(() => import("@views/Technician/Leave")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "LEAVE",
    moduleAction: "view",
  },
];

export default technicianLeaveRoutes;
