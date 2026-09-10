import { lazyPage as lazy } from "./../lazyPage.js";

const leadsPublicRoutes = [
  {
    path: "/l/:campaign/:platform",
    component: lazy(
      () => import("@views/Public/Leads/CaptureForm"),
      "LeadCaptureForm",
    ),
    protected: false,
  },
];

export default leadsPublicRoutes;
