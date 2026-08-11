import { lazyPage as lazy } from "./../lazyPage.js";

const formRoutes = [
  {
    path: "/forms/onboarding/:token",
    component: lazy(
      () => import("@views/Public/HrForms/OnboardingForm"),
      "OnboardingForm",
    ),
    protected: false,
  },
  {
    path: "/forms/retirement/:token/status/:accessToken",
    component: lazy(
      () => import("@views/Public/HrForms/RetirementStatus"),
      "RetirementStatus",
    ),
    protected: false,
  },
  {
    path: "/forms/retirement/:token",
    component: lazy(
      () => import("@views/Public/HrForms/RetirementForm"),
      "RetirementForm",
    ),
    protected: false,
  },
];

export default formRoutes;
