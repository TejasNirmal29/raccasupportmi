import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianProfileRoutes = [
  {
    path: "/technician/profile",
    component: lazy(() => import("@views/Technician/ProfileUpdate")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
];

export default technicianProfileRoutes;
