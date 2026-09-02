import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same vendor screens as Super Admin, under the technician portal paths. */
const technicianVendorRoutes = [
  {
    path: "/technician/vendors",
    component: lazy(() => import("@views/SuperAdmin/Vendors")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    modulesAny: [
      { module: "VENDORS", action: "view" },
      { module: "VENDORS", action: "create" },
    ],
  },
  {
    path: "/technician/vendors/new",
    component: lazy(() => import("@views/SuperAdmin/Vendors/Create")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "VENDORS",
    moduleAction: "create",
  },
  {
    path: "/technician/vendors/edit/:id",
    component: lazy(() => import("@views/SuperAdmin/Vendors/Edit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "VENDORS",
    moduleAction: "edit",
  },
];

export default technicianVendorRoutes;
