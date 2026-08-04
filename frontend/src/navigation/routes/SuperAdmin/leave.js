import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const leaveRoutes = [
  {
    path: "/super-admin/leave",
    component: lazy(() => import("@views/SuperAdmin/Leave")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "LEAVE",
    moduleAction: "view",
  },
];

export default leaveRoutes;
