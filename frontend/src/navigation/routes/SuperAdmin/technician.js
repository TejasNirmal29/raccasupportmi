import { lazy } from "react";
import Constants from "@constants";

const superAdminBranchRoutes = [
  {
    path: "/super-admin/technicians",
    component: lazy(() => import("@views/SuperAdmin/Technicians")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/technicians/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Technicians/TechnicianDetail"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/technicians/edit/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Technicians/EditTechnicians"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/technicians/create",
    component: lazy(
      () => import("@views/SuperAdmin/Technicians/CreateTechnicians"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminBranchRoutes;
