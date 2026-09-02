import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same purchase order screens as Super Admin, under technician portal paths. */
const technicianPurchaseOrderRoutes = [
  {
    path: "/technician/purchase-orders",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    modulesAny: [
      { module: "PURCHASE_ORDERS", action: "view" },
      { module: "CUSTOMER_POS", action: "view" },
    ],
  },
  {
    path: "/technician/purchase-orders/new",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/CreateEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ORDERS",
    moduleAction: "create",
  },
  {
    path: "/technician/purchase-orders/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/CreateEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ORDERS",
    moduleAction: "edit",
  },
  {
    path: "/technician/purchase-orders/:id",
    component: lazy(() => import("@views/SuperAdmin/PurchaseOrders/Detail")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ORDERS",
    moduleAction: "view",
  },
];

export default technicianPurchaseOrderRoutes;
