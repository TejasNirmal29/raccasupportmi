import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminLeadRoutes = [
  {
    path: "/super-admin/leads",
    component: lazy(() => import("@views/SuperAdmin/Leads")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "LEADS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/leads/create",
    component: lazy(() => import("@views/SuperAdmin/Leads/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "LEADS",
    moduleAction: "create",
  },
  {
    path: "/super-admin/leads/campaigns",
    component: lazy(() => import("@views/SuperAdmin/Leads/Campaigns")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "LEADS",
    moduleAction: "view",
  },
  {
    path: "/super-admin/leads/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Leads/CreateEdit")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "LEADS",
    moduleAction: "edit",
  },
];

export default superAdminLeadRoutes;
