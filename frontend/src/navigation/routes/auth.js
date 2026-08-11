import { lazyPage as lazy } from "./../lazyPage.js";

const authRoutes = [
  {
    path: "/auth/admin-login",
    component: lazy(() => import("@views/Auth/AdminLogin")),
    protected: false,
  },
  {
    path: "/auth/technician-login",
    component: lazy(() => import("@views/Auth/TechnicianLogin")),
    protected: false,
  },
  {
    path: "/auth/forgot-password",
    component: lazy(() => import("@views/Auth/ForgotPassword")),
    protected: false,
  },
  {
    path: "/reset-password",
    component: lazy(() => import("@views/Auth/ResetPassword")),
    protected: false,
  },
  {
    path: "/auth/change-password",
    component: lazy(() => import("@views/Auth/ChangePassword")),
    protected: true,
  },
  {
    path: "/auth/mfa",
    component: lazy(() => import("@views/Auth/MfaSettings")),
    protected: true,
  },

  {
    path: "/auth/logout",
    component: lazy(() => import("@views/Auth/Logout")),
    protected: true,
  },
];

export default authRoutes;
