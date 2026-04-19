import React from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import { useSelector } from "react-redux";
import routes from "./routes";
import NoMatch from "@views/NoMatch";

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
                  path="/auth/technician-login"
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

const ProtectedRoute = ({ children, token, userRole, requiredRole, path }) => {
  if (!token) {
    return <Navigate to={path} replace />;
  }

  if (requiredRole && userRole !== requiredRole) {
    return <Navigate to="/auth/technician-login" replace />;
  }

  return children;
};
