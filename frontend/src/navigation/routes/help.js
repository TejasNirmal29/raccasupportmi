import { lazyPage as lazy } from "./../lazyPage.js";

const helpRoutes = [
  {
    path: "/help",
    component: lazy(() => import("@views/HelpAndGuidance")),
    protected: true,
  },
];

export default helpRoutes;

