import { lazy } from "react";
import Constants from "@constants";

const superAdminAuditRoutes = [
  {
    path: "/super-admin/audit-trail",
    component: lazy(() => import("@views/SuperAdmin/AuditTrail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/super-admin/audit-trail/:id",
    component: lazy(() => import("@views/SuperAdmin/AuditTrail/View")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
  {
    path: "/:legacyPrefix/super-admin/audit-trail/:id",
    component: lazy(() => import("@views/SuperAdmin/AuditTrail/View")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminAuditRoutes;
