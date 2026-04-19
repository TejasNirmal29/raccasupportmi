import { lazy } from "react";
import Constants from "@constants";

const superAdminAdminRoutes = [
  {
    path: "/super-admin/admins",
    component: lazy(() => import("@views/SuperAdmin/Admin")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/admins/create",
    component: lazy(() => import("@views/SuperAdmin/Admin/CreateAdmin")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/admins/edit/:id",
    component: lazy(() => import("@views/SuperAdmin/Admin/EditAdmin")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];
export default superAdminAdminRoutes;
