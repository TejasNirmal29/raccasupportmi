import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const customerPoRoutes = [
  {
    path: "/super-admin/customer-pos",
    component: lazy(
      () => import("@views/SuperAdmin/CustomerPos/ListRedirect"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMER_POS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/customer-pos/new",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/Create")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMER_POS",
    moduleAction: "create",
  },
  {
    path: "/super-admin/customer-pos/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/Create")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMER_POS",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/customer-pos/:id",
    component: lazy(() => import("@views/SuperAdmin/CustomerPos/Detail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "CUSTOMER_POS",
    moduleAction: "view",
  },
];

export default customerPoRoutes;
