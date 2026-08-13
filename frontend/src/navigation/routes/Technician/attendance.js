import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianAttendanceRoutes = [
  {
    path: "/technician/attendance",
    component: lazy(() => import("@views/Technician/Attendance")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "ATTENDANCE",
    moduleAction: "view",
  },
];

export default technicianAttendanceRoutes;
