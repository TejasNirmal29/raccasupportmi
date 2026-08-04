import { useMemo } from "react";
import { useSelector } from "react-redux";
import { normalizeModulePermissions, MODULE } from "@hooks/useModulePermission";

/**
 * Quotation permissions — prefers module matrix, falls back to legacy flags.
 */
export default function useQuotationPermissions() {
  const user = useSelector((s) => s.auth?.user);
  const isTechnician = user?.role === "TECHNICIAN";

  return useMemo(() => {
    const isSystemAdmin = Boolean(user?.isSystemAdmin);
    const grants = normalizeModulePermissions(user?.modulePermissions);
    const q = grants[MODULE.QUOTATIONS];

    if (isSystemAdmin) {
      return {
        isSystemAdmin: true,
        isTechnician: false,
        viewOnly: false,
        canView: true,
        canCreate: true,
        canEdit: true,
        canApprove: true,
        canExport: true,
        canDelete: true,
        canManageSettings: true,
      };
    }

    if (q) {
      const canCreate = Boolean(q.canCreate);
      const canEdit = Boolean(q.canEdit);
      const canView = Boolean(q.canView || canCreate || canEdit);
      return {
        isSystemAdmin: false,
        isTechnician,
        viewOnly: canView && !canCreate && !canEdit,
        canView,
        canCreate,
        canEdit,
        canApprove: isTechnician ? false : Boolean(q.canApprove),
        canExport: canView,
        canDelete: false,
        canManageSettings: !isTechnician && canEdit,
      };
    }

    if (isTechnician) {
      const canCreate = Boolean(user?.quotationCanCreate);
      const canEdit = Boolean(user?.quotationCanEdit);
      const canExport = Boolean(user?.quotationCanExport);
      return {
        isSystemAdmin: false,
        isTechnician: true,
        viewOnly: false,
        canView: canCreate || canEdit || canExport,
        canCreate,
        canEdit,
        canApprove: false,
        canExport,
        canDelete: false,
        canManageSettings: false,
      };
    }

    const viewOnly = Boolean(user?.quotationViewOnly);
    if (viewOnly) {
      return {
        isSystemAdmin: false,
        isTechnician: false,
        viewOnly: true,
        canView: true,
        canCreate: false,
        canEdit: false,
        canApprove: false,
        canExport: Boolean(user?.quotationCanExport),
        canDelete: false,
        canManageSettings: false,
      };
    }

    // No module grant and no legacy flags → deny (do not fail-open)
    const canCreate = Boolean(user?.quotationCanCreate);
    const canEdit = Boolean(user?.quotationCanEdit);
    const canExport = Boolean(user?.quotationCanExport);
    const canApprove = Boolean(user?.quotationCanApprove);
    const canView = canCreate || canEdit || canExport || canApprove;

    return {
      isSystemAdmin: false,
      isTechnician: false,
      viewOnly: false,
      canView,
      canCreate,
      canEdit,
      canApprove,
      canExport: canExport || canView,
      canDelete: false,
      canManageSettings: canEdit,
    };
  }, [user, isTechnician]);
}
