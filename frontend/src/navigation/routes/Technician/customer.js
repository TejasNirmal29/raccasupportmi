import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same customer screens as Super Admin, under the technician portal paths. */
const technicianCustomerRoutes = [
  {
    path: "/technician/customers",
    component: lazy(() => import("@views/SuperAdmin/Customers")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    modulesAny: [
      { module: "CUSTOMERS", action: "view" },
      { module: "CUSTOMERS", action: "create" },
      { module: "CUSTOMER_POS", action: "view" },
    ],
  },
  {
    path: "/technician/customers/create",
    component: lazy(() => import("@views/SuperAdmin/Customers/CreateCustomer")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "CUSTOMERS",
    moduleAction: "create",
  },
  {
    path: "/technician/customers/edit/:id",
    component: lazy(() => import("@views/SuperAdmin/Customers/EditCustomer")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "CUSTOMERS",
    moduleAction: "edit",
  },
  {
    path: "/technician/customers/:id",
    component: lazy(() => import("@views/SuperAdmin/Customers/CustomerDetails")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    modulesAny: [
      { module: "CUSTOMERS", action: "view" },
      { module: "CUSTOMER_POS", action: "view" },
    ],
  },
];

export default technicianCustomerRoutes;
