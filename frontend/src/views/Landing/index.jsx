import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
/**
 * Welcome Component - Pure Logic Redirector
 * Handles initial routing based on Auth Token and User Role.
 * Shows loading while checking auth state.
 */
function Welcome() {
  const navigate = useNavigate();

  // 1. Extract auth state from Redux
  const { token, user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!token) {
      navigate("/auth/technician-login", { replace: true });
      return;
    }

    // 3. If token exists, route based on the role
    const role = user?.role;

    switch (role) {
      case "SUPER_ADMIN":
        navigate("/super-admin/home", { replace: true });
        break;
      case "MANAGER":
        navigate("/manager/home", { replace: true });
        break;
      default:
        navigate("/auth/technician-login", { replace: true });
        break;
    }
  }, [token, user, navigate]);

  // Show loading while checking auth state and navigating
  return null;
}

export default Welcome;
