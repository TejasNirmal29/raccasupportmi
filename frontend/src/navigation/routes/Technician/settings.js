import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianSettingsRoutes = [
  {
    path: "/technician/settings",
    component: lazy(() => import("@views/Technician/Settings")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
];

export default technicianSettingsRoutes;
