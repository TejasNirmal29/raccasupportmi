import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const superAdminProfileRoutes = [
  {
    path: "/super-admin/profile",
    component: lazy(() => import("@views/SuperAdmin/Admin/EditAdmin")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
  },
];

export default superAdminProfileRoutes;
