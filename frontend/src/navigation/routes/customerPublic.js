import { lazyPage as lazy } from "./../lazyPage.js";

const customerPublicRoutes = [
  {
    path: "/c/:slug",
    component: lazy(
      () => import("@views/Public/CustomerStatus"),
      "CustomerStatus",
    ),
    protected: false,
  },
];

export default customerPublicRoutes;