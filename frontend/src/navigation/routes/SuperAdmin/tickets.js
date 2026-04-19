import { lazy } from "react";
import Constants from "@constants";

const superAdminTicketsRoutes = [
  {
    path: "/super-admin/all-calls/add-call",
    component: lazy(() => import("@views/SuperAdmin/Tickets/CreateTicket")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/all-calls",
    component: lazy(() => import("@views/SuperAdmin/Tickets")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/all-calls/:id",
    component: lazy(() => import("@views/SuperAdmin/Tickets/TicketDetails")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/all-calls/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Tickets/EditTicketDetails")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/all-calls/:id/status",
    component: lazy(() => import("@views/SuperAdmin/Tickets/UpdateTicketStatus")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminTicketsRoutes;
