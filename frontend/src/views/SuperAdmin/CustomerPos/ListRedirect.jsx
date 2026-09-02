import { Navigate, useLocation } from "react-router-dom";
import { purchaseOrderBasePath } from "@helpers/portalPaths";

/** Old Customer POs list URL → Purchase Orders hub (Customer PO tab). */
export default function CustomerPoListRedirect() {
  const { pathname } = useLocation();
  return (
    <Navigate
      to={`${purchaseOrderBasePath(pathname)}?tab=customer`}
      replace
    />
  );
}
