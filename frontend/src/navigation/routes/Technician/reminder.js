import { lazy } from "react";
import Constants from "@constants";

const reminderRoutes = [
  {
    path: "/technician/reminders",
    component: lazy(() => import("@views/Technician/Reminder")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
];

export default reminderRoutes;
