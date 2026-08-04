import { useMemo } from "react";
import { useSelector } from "react-redux";

/**
 * Quotation module permissions from authenticated user profile.
 * Mirrors backend `hasQuotationPermission` in quotations/permissions.mts.
 */
export default function useQuotationPermissions() {
  const user = useSelector((s) => s.auth?.user);
  const isTechnician = user?.role === "TECHNICIAN";

  return useMemo(() => {
    const isSystemAdmin = Boolean(user?.isSystemAdmin);
    const viewOnly = Boolean(user?.quotationViewOnly) && !isSystemAdmin;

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

    return {
      isSystemAdmin: false,
      isTechnician: false,
      viewOnly: false,
      canView: true,
      canCreate: Boolean(user?.quotationCanCreate),
      canEdit: Boolean(user?.quotationCanEdit),
      canApprove: Boolean(user?.quotationCanApprove),
      canExport: Boolean(user?.quotationCanExport),
      canDelete: false,
      canManageSettings: Boolean(user?.quotationCanEdit),
    };
  }, [user, isTechnician]);
}
