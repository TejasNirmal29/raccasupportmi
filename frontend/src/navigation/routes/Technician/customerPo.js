import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same customer PO screens as Super Admin, under technician portal paths. */
const technicianCustomerPoRoutes = [
  {
    path: "/technician/customer-pos",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/ListRedirect")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "CUSTOMER_POS",
    moduleAction: "view",
  },
  {
    path: "/technician/customer-pos/new",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/Create")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "CUSTOMER_POS",
    moduleAction: "create",
  },
  {
    path: "/technician/customer-pos/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/Create")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "CUSTOMER_POS",
    moduleAction: "edit",
  },
  {
    path: "/technician/customer-pos/:id",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/Detail")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "CUSTOMER_POS",
    moduleAction: "view",
  },
];

export default technicianCustomerPoRoutes;
