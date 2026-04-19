import { lazy } from "react";
import Constants from "@constants";

const superAdminServiceRoutes = [
  {
    path: "/super-admin/product-categories",
    component: lazy(() => import("@views/SuperAdmin/Services")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/product-categories/edit/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Services/CreateEditService"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/product-categories/create",
    component: lazy(
      () => import("@views/SuperAdmin/Services/CreateEditService"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminServiceRoutes;
