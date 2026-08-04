import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const reminderRoutes = [
  {
    path: "/technician/reminders",
    component: lazy(() => import("@views/Technician/Reminder")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "REMINDERS",
    moduleAction: "view",
  },
];

export default reminderRoutes;
