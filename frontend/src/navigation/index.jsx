import React from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import { useSelector } from "react-redux";
import routes from "./routes";
import NoMatch from "@views/NoMatch";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import Constant from "@constants";

function Navigation() {
  const { token, user } = useSelector((state) => state.auth);

  return (
    <Routes>
      {routes.map((Page, key) => {
        if (Page.protected) {
          return (
            <Route
              key={key}
              path={Page.path}
              element={
                <ProtectedRoute
                  token={token}
                  userRole={user?.role}
                  requiredRole={Page.role}
                  quotationPermission={Page.quotationPermission}
                  loginPath={
                    Page.role === Constant.Role.SUPER_ADMIN
                      ? "/auth/admin-login"
                      : "/auth/technician-login"
                  }
                >
                  <Page.component />
                </ProtectedRoute>
              }
            />
          );
        }
        return (
          <Route key={key} path={Page.path} element={<Page.component />} />
        );
      })}
      <Route path="*" element={<NoMatch />} />
    </Routes>
  );
}

export default Navigation;

function QuotationPermissionGate({ permission, children }) {
  const perms = useQuotationPermissions();
  const user = useSelector((s) => s.auth?.user);
  const homePath =
    user?.role === "TECHNICIAN" ? "/technician/home" : "/super-admin/home";

  const allowed =
    permission === "view"
      ? perms.canView
      : permission === "create"
        ? perms.canCreate
        : permission === "edit"
          ? perms.canEdit
          : permission === "settings"
            ? perms.isSystemAdmin
            : true;

  if (!allowed) {
    return <Navigate to={homePath} replace />;
  }

  return children;
}

const ProtectedRoute = ({
  children,
  token,
  userRole,
  requiredRole,
  quotationPermission,
  loginPath = "/auth/technician-login",
}) => {
  if (!token) {
    return <Navigate to={loginPath} replace />;
  }

  if (requiredRole && userRole !== requiredRole) {
    return (
      <Navigate
        to={
          requiredRole === Constant.Role.SUPER_ADMIN
            ? "/auth/admin-login"
            : "/auth/technician-login"
        }
        replace
      />
    );
  }

  if (quotationPermission) {
    return (
      <QuotationPermissionGate permission={quotationPermission}>
        {children}
      </QuotationPermissionGate>
    );
  }

  return children;
};
