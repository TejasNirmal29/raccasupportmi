import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

/** Same Delivery Challan screens as Super Admin, under technician portal paths. */
const technicianDeliveryChallanRoutes = [
  {
    path: "/technician/delivery-challans",
    component: lazy(() => import("@views/SuperAdmin/DeliveryChallans")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "view",
  },
  {
    path: "/technician/delivery-challans/new",
    component: lazy(
      () => import("@views/SuperAdmin/DeliveryChallans/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "create",
  },
  {
    path: "/technician/delivery-challans/:id/edit",
    component: lazy(
      () => import("@views/SuperAdmin/DeliveryChallans/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "edit",
  },
  {
    path: "/technician/delivery-challans/:id",
    component: lazy(() => import("@views/SuperAdmin/DeliveryChallans/Detail")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "view",
  },
];

export default technicianDeliveryChallanRoutes;
