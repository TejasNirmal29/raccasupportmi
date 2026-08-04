import { lazyPage as lazy } from "./../lazyPage.js";

const pagesRoutes = [
  {
    path: "/",
    component: lazy(() => import("@views/Landing")),
    protected: false,
  },
];

export default pagesRoutes;
