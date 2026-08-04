import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const purchaseOrderRoutes = [
  {
    path: "/super-admin/purchase-orders",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/List")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ORDERS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/purchase-orders/new",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ORDERS",
    moduleAction: "create",
  },
  {
    path: "/super-admin/purchase-orders/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ORDERS",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/purchase-orders/:id",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/Detail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ORDERS",
    moduleAction: "view",
  },
];

export default purchaseOrderRoutes;
