import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const inventoryRoutes = [
  {
    path: "/super-admin/products",
    component: lazy(() => import("@views/SuperAdmin/Inventory/List")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "view",
  },
  {
    path: "/super-admin/products/new",
    component: lazy(() => import("@views/SuperAdmin/Inventory/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "create",
  },
  {
    path: "/super-admin/products/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Inventory/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/products/:id",
    component: lazy(() => import("@views/SuperAdmin/Inventory/Detail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "view",
  },
  {
    path: "/super-admin/inventory",
    component: lazy(() => import("@views/SuperAdmin/Inventory/List")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "view",
  },
  {
    path: "/super-admin/inventory/new",
    component: lazy(() => import("@views/SuperAdmin/Inventory/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "create",
  },
  {
    path: "/super-admin/inventory/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Inventory/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/inventory/:id",
    component: lazy(() => import("@views/SuperAdmin/Inventory/Detail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "INVENTORY",
    moduleAction: "view",
  },
];

export default inventoryRoutes;
