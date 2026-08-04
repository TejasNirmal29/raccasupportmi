import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianTicketsRoutes = [
  {
    path: "/technician/all-calls/add-call",
    component: lazy(() => import("@views/Technician/Tickets/CreateTicket")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "TICKETS",
    moduleAction: "create",
  },
  {
    path: "/technician/all-calls",
    component: lazy(() => import("@views/Technician/Tickets")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "TICKETS",
    moduleAction: "view",
  },
  {
    path: "/technician/all-calls/:id",
    component: lazy(() => import("@views/Technician/Tickets/TicketDetails")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "TICKETS",
    moduleAction: "view",
  },
];

export default technicianTicketsRoutes;
