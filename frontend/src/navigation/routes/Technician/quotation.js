import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

/** Same quotation screens as Super Admin, under the technician portal paths. */
const technicianQuotationRoutes = [
  {
    path: "/technician/quotations",
    component: lazy(() => import("@views/SuperAdmin/Quotations/List")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    quotationPermission: "view",
  },
  {
    path: "/technician/quotations/create",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationForm"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    quotationPermission: "create",
  },
  {
    path: "/technician/quotations/:id/edit",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationForm"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    quotationPermission: "edit",
  },
  {
    path: "/technician/quotations/:id",
    component: lazy(
      () => import("@views/SuperAdmin/Quotations/QuotationView"),
    ),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    quotationPermission: "view",
  },
];

export default technicianQuotationRoutes;
