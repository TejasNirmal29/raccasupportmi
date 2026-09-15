import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same inventory/product screens as Super Admin, under technician portal paths. */
const technicianInventoryRoutes = [
  {
    path: "/technician/products",
    component: lazy(() => import("@views/SuperAdmin/Inventory/List")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "INVENTORY",
    moduleAction: "view",
  },
  {
    path: "/technician/products/:id",
    component: lazy(() => import("@views/SuperAdmin/Inventory/Detail")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "INVENTORY",
    moduleAction: "view",
  },
  {
    path: "/technician/products/new",
    component: lazy(() => import("@views/SuperAdmin/Inventory/CreateEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "INVENTORY",
    moduleAction: "create",
  },
  {
    path: "/technician/products/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Inventory/CreateEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "INVENTORY",
    moduleAction: "edit",
  },
  {
    path: "/technician/inventory",
    component: lazy(() => import("@views/SuperAdmin/Inventory/List")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "INVENTORY",
    moduleAction: "view",
  },
  {
    path: "/technician/inventory/:id",
    component: lazy(() => import("@views/SuperAdmin/Inventory/Detail")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "INVENTORY",
    moduleAction: "view",
  },
];

export default technicianInventoryRoutes;
