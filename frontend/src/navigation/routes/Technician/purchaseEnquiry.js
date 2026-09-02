import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same purchase enquiry screens as Super Admin, under technician portal paths. */
const technicianPurchaseEnquiryRoutes = [
  {
    path: "/technician/purchase-enquiries",
    component: lazy(() => import("@views/SuperAdmin/PurchaseEnquiries/List")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "view",
  },
  {
    path: "/technician/purchase-enquiries/new",
    component: lazy(
      () => import("@views/SuperAdmin/PurchaseEnquiries/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "create",
  },
  {
    path: "/technician/purchase-enquiries/:id/edit",
    component: lazy(
      () => import("@views/SuperAdmin/PurchaseEnquiries/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "edit",
  },
  {
    path: "/technician/purchase-enquiries/:id",
    component: lazy(() => import("@views/SuperAdmin/PurchaseEnquiries/Detail")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "PURCHASE_ENQUIRY",
    moduleAction: "view",
  },
];

export default technicianPurchaseEnquiryRoutes;
