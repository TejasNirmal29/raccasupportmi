import { lazyPage as lazy } from "../../lazyPage.js";
import Constants from "@constants";

const technicianLeadRoutes = [
  {
    path: "/technician/leads",
    component: lazy(() => import("@views/SuperAdmin/Leads")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "LEADS",
    moduleAction: "view",
  },
  {
    path: "/technician/leads/create",
    component: lazy(() => import("@views/SuperAdmin/Leads/CreateEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "LEADS",
    moduleAction: "create",
  },
  {
    path: "/technician/leads/campaigns",
    component: lazy(() => import("@views/SuperAdmin/Leads/Campaigns")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "LEADS",
    moduleAction: "view",
  },
  {
    path: "/technician/leads/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Leads/CreateEdit")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "LEADS",
    moduleAction: "edit",
  },
];

export default technicianLeadRoutes;
