import { lazy } from "react";
import Constants from "@constants";

const technicianTicketsRoutes = [
  {
    path: "/technician/all-calls/add-call",
    component: lazy(() => import("@views/Technician/Tickets/CreateTicket")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
  {
    path: "/technician/all-calls",
    component: lazy(() => import("@views/Technician/Tickets")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
  {
    path: "/technician/all-calls/:id",
    component: lazy(() => import("@views/Technician/Tickets/TicketDetails")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
];

export default technicianTicketsRoutes;
