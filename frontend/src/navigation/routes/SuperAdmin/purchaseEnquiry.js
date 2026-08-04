import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const purchaseEnquiryRoutes = [
  {
    path: "/super-admin/purchase-enquiries",
    component: lazy(() => import("@views/SuperAdmin/PurchaseEnquiries/List")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "view",
  },
  {
    path: "/super-admin/purchase-enquiries/new",
    component: lazy(
      () => import("@views/SuperAdmin/PurchaseEnquiries/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "create",
  },
  {
    path: "/super-admin/purchase-enquiries/:id/edit",
    component: lazy(
      () => import("@views/SuperAdmin/PurchaseEnquiries/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/purchase-enquiries/:id",
    component: lazy(() => import("@views/SuperAdmin/PurchaseEnquiries/Detail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "view",
  },
];

export default purchaseEnquiryRoutes;
