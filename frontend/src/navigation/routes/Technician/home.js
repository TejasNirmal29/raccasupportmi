import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianHomeRoutes = [
  {
    path: "/technician/home",
    component: lazy(() => import("@views/Technician/Home")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
];

export default technicianHomeRoutes;
