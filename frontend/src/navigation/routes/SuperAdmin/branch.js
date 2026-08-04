import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const branchRoutes = [
  {
    path: "/super-admin/branches",
    component: lazy(() => import("@views/SuperAdmin/Branches")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "BRANCHES",
    moduleAction: "view",
  },
];

export default branchRoutes;
