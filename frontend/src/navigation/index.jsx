import React from "react";
import { Navigate, Routes, Route, useNavigate } from "react-router-dom";
import { Result, Button, Spin } from "antd";
import { useSelector } from "react-redux";
import routes from "./routes";
import NoMatch from "@views/NoMatch";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import useModulePermission from "@hooks/useModulePermission";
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
                  module={Page.module}
                  moduleAction={Page.moduleAction || "view"}
                  modulesAny={Page.modulesAny}
                  systemAdminOnly={Page.systemAdminOnly}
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

function PermissionDenied({ homePath }) {
  const navigate = useNavigate();
  return (
    <div style={{ padding: 48 }}>
      <Result
        status="403"
        title="Access denied"
        subTitle="You do not have permission to open this page. Ask an administrator to update your role."
        extra={
          <Button type="primary" onClick={() => navigate(homePath)}>
            Back to home
          </Button>
        }
      />
    </div>
  );
}

function QuotationPermissionGate({ permission, children }) {
  const perms = useQuotationPermissions();
  const { permissionsLoading, permissionsReady } = useModulePermission();
  const user = useSelector((s) => s.auth?.user);
  const homePath =
    user?.role === "TECHNICIAN" ? "/technician/home" : "/super-admin/home";

  // Wait for the first server validation of the permission matrix before
  // deciding — persisted grants may be stale (e.g. a module granted after the
  // user's previous login) and would otherwise produce a false denial.
  if (permissionsLoading || !permissionsReady) {
    return (
      <div style={{ padding: 48, textAlign: "center" }}>
        <Spin size="large" tip="Checking permissions…" />
      </div>
    );
  }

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
    return <PermissionDenied homePath={homePath} />;
  }

  return children;
}

function ModulePermissionGate({ module, action = "view", modulesAny, children }) {
  const { can, isSystemAdmin, permissionsReady, permissionsLoading } =
    useModulePermission();
  const user = useSelector((s) => s.auth?.user);
  const homePath =
    user?.role === "TECHNICIAN" ? "/technician/home" : "/super-admin/home";

  if (!module && !modulesAny?.length) return children;
  if (isSystemAdmin) return children;
  // Gate until the first server validation completes. Background focus
  // refreshes must not remount the route (that wiped Close/Partial modals
  // after a native file pick), so only the initial load waits here.
  if (!permissionsReady || permissionsLoading) {
    return (
      <div style={{ padding: 48, textAlign: "center" }}>
        <Spin size="large" tip="Checking permissions…" />
      </div>
    );
  }
  const allowed = modulesAny?.length
    ? modulesAny.some((entry) => can(entry.module, entry.action || "view"))
    : can(module, action);
  if (!allowed) {
    return <PermissionDenied homePath={homePath} />;
  }
  return children;
}

const ProtectedRoute = ({
  children,
  token,
  userRole,
  requiredRole,
  quotationPermission,
  module,
  moduleAction,
  modulesAny,
  systemAdminOnly,
  loginPath = "/auth/technician-login",
}) => {
  const user = useSelector((s) => s.auth?.user);

  if (!token) {
    return <Navigate to={loginPath} replace />;
  }

  if (user?.mfaEnrollmentRequired) {
    const path = window.location.pathname;
    if (path !== "/auth/mfa" && path !== "/auth/logout") {
      return <Navigate to="/auth/mfa" replace />;
    }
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

  if (systemAdminOnly && !user?.isSystemAdmin) {
    const homePath =
      userRole === "TECHNICIAN" ? "/technician/home" : "/super-admin/home";
    return <PermissionDenied homePath={homePath} />;
  }

  if (quotationPermission) {
    return (
      <QuotationPermissionGate permission={quotationPermission}>
        {children}
      </QuotationPermissionGate>
    );
  }

  if (module || modulesAny?.length) {
    return (
      <ModulePermissionGate
        module={module}
        action={moduleAction}
        modulesAny={modulesAny}
      >
        {children}
      </ModulePermissionGate>
    );
  }

  return children;
};
