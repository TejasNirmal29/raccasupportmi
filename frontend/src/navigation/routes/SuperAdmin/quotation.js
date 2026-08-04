import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const quotationRoutes = [
  {
    path: "/super-admin/quotations",
    component: lazy(() => import("@views/SuperAdmin/Quotations/List")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    quotationPermission: "view",
  },
  {
    path: "/super-admin/quotations/dashboard",
    component: lazy(() => import("@views/SuperAdmin/Quotations/Dashboard")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    quotationPermission: "view",
  },
  {
    path: "/super-admin/quotations/settings",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationSettings"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    quotationPermission: "settings",
  },
  {
    path: "/super-admin/quotations/create",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationForm"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    quotationPermission: "create",
  },
  {
    path: "/super-admin/quotations/:id/edit",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationForm"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    quotationPermission: "edit",
  },
  {
    path: "/super-admin/quotations/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationView"),
    ),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    quotationPermission: "view",
  },
];

export default quotationRoutes;
