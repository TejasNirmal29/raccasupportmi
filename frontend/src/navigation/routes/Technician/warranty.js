import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same warranty screens as Super Admin, under the technician portal paths. */
const technicianWarrantyRoutes = [
  {
    path: "/technician/warranty",
    component: lazy(() => import("@views/SuperAdmin/Warranty")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "WARRANTY",
    moduleAction: "view",
  },
  {
    path: "/technician/warranty/create",
    component: lazy(() => import("@views/SuperAdmin/Warranty/WarrantyCreate")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "WARRANTY",
    moduleAction: "create",
  },
  {
    path: "/technician/warranty/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Warranty/WarrantyEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "WARRANTY",
    moduleAction: "edit",
  },
  {
    path: "/technician/warranty/:id",
    component: lazy(() => import("@views/SuperAdmin/Warranty/WarrantyView")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "WARRANTY",
    moduleAction: "view",
  },
];

export default technicianWarrantyRoutes;
