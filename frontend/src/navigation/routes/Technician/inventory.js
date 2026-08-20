import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same inventory screens as Super Admin, under technician portal paths. */
const technicianInventoryRoutes = [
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
