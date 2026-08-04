import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminBranchRoutes = [
  {
    path: "/super-admin/technicians",
    component: lazy(() => import("@views/SuperAdmin/Technicians")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "TECHNICIANS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/technicians/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Technicians/TechnicianDetail"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "TECHNICIANS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/technicians/edit/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Technicians/EditTechnicians"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "TECHNICIANS",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/technicians/create",
    component: lazy(
      () => import("@views/SuperAdmin/Technicians/CreateTechnicians"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "TECHNICIANS",
    moduleAction: "create",
  },
];

export default superAdminBranchRoutes;
