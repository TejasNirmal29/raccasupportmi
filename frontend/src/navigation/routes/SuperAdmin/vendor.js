import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const vendorRoutes = [
  {
    path: "/super-admin/vendors",
    component: lazy(() => import("@views/SuperAdmin/Vendors")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "VENDORS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/vendors/new",
    component: lazy(() => import("@views/SuperAdmin/Vendors/Create")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "VENDORS",
    moduleAction: "create",
  },
  {
    path: "/super-admin/vendors/edit/:id",
    component: lazy(() => import("@views/SuperAdmin/Vendors/Edit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "VENDORS",
    moduleAction: "edit",
  },
];

export default vendorRoutes;
