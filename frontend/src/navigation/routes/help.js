import { lazy } from "react";

const helpRoutes = [
  {
    path: "/help",
    component: lazy(() => import("@views/HelpAndGuidance")),
    protected: true,
  },
];

export default helpRoutes;

