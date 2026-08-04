import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const roleRoutes = [
  {
    path: "/super-admin/roles",
    component: lazy(() => import("@views/SuperAdmin/Roles")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "ROLES",
    moduleAction: "view",
  },
  {
    path: "/super-admin/roles/:id",
    component: lazy(() => import("@views/SuperAdmin/Roles/Edit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "ROLES",
    moduleAction: "edit",
  },
];

export default roleRoutes;
