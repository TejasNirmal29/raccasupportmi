import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const departmentRoutes = [
  {
    path: "/super-admin/departments",
    component: lazy(() => import("@views/SuperAdmin/Departments")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "DEPARTMENTS",
    moduleAction: "view",
  },
];

export default departmentRoutes;
