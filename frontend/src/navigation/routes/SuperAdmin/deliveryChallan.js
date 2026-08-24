import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const deliveryChallanRoutes = [
  {
    path: "/super-admin/delivery-challans",
    component: lazy(() => import("@views/SuperAdmin/DeliveryChallans")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/delivery-challans/settings",
    component: lazy(
      () => import("@views/SuperAdmin/DeliveryChallans/Settings"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/delivery-challans/new",
    component: lazy(() =>
      import("@views/SuperAdmin/DeliveryChallans/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "create",
  },
  {
    path: "/super-admin/delivery-challans/:id/edit",
    component: lazy(() =>
      import("@views/SuperAdmin/DeliveryChallans/CreateEdit"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "edit",
  },
  {
    path: "/super-admin/delivery-challans/:id",
    component: lazy(() => import("@views/SuperAdmin/DeliveryChallans/Detail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "DELIVERY_CHALLANS",
    moduleAction: "view",
  },
];

export default deliveryChallanRoutes;
