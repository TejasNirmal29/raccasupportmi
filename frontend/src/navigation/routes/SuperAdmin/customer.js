import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminCustomerRoutes = [
  {
    path: "/super-admin/customers",
    component: lazy(() => import("@views/SuperAdmin/Customers")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    modulesAny: [
      { module: "CUSTOMERS", action: "view" },
      { module: "CUSTOMERS", action: "create" },
    ],
  },
  {
    path: "/super-admin/customers/create",
    component: lazy(() => import("@views/SuperAdmin/Customers/CreateCustomer")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMERS",
    moduleAction: "create",
  },
  {
    path: "/super-admin/customers/edit/:id",
    component: lazy(() => import("@views/SuperAdmin/Customers/EditCustomer")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMERS",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/customers/:id",
    component: lazy(() => import("@views/SuperAdmin/Customers/CustomerDetails")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMERS",
    moduleAction: "view",
  },
];

export default superAdminCustomerRoutes;
