import { lazy } from "react";
import Constants from "@constants";

const warrantyRoutes = [
  {
    path: "/super-admin/warranty",
    component: lazy(() => import("@views/SuperAdmin/Warranty")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/warranty/:id",
    component: lazy(() => import("@views/SuperAdmin/Warranty/WarrantyView")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/warranty/create",
    component: lazy(() => import("@views/SuperAdmin/Warranty/WarrantyCreate")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/warranty/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Warranty/WarrantyEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default warrantyRoutes;
