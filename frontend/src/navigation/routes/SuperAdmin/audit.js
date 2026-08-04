import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminAuditRoutes = [
  {
    path: "/super-admin/audit-trail",
    component: lazy(() => import("@views/SuperAdmin/AuditTrail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "AUDIT",
    moduleAction: "view",
  },
  {
    path: "/super-admin/audit-trail/:id",
    component: lazy(() => import("@views/SuperAdmin/AuditTrail/View")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "AUDIT",
    moduleAction: "view",
  },
  {
    path: "/:legacyPrefix/super-admin/audit-trail/:id",
    component: lazy(() => import("@views/SuperAdmin/AuditTrail/View")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "AUDIT",
    moduleAction: "view",
  },
];

export default superAdminAuditRoutes;
