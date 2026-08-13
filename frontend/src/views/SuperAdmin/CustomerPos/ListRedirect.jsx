import { Navigate } from "react-router-dom";

/** Old Customer POs list URL → Purchase Orders hub (Customer PO tab). */
export default function CustomerPoListRedirect() {
  return <Navigate to="/super-admin/purchase-orders?tab=customer" replace />;
}
