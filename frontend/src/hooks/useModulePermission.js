import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { patchUser } from "@redux/features/auth/slice";
import { useLazyGetMyPermissionsQuery } from "@redux/api/authApi";

/** Matches backend `AppModule` enum. */
export const MODULE = {
  TICKETS: "TICKETS",
  WARRANTY: "WARRANTY",
  QUOTATIONS: "QUOTATIONS",
  PURCHASE_ENQUIRY: "PURCHASE_ENQUIRY",
  PURCHASE_ORDERS: "PURCHASE_ORDERS",
  IRAVYA_PROCUREMENT: "IRAVYA_PROCUREMENT",
  CUSTOMER_POS: "CUSTOMER_POS",
  DELIVERY_CHALLANS: "DELIVERY_CHALLANS",
  INVENTORY: "INVENTORY",
  EXPENSES: "EXPENSES",
  ATTENDANCE: "ATTENDANCE",
  LEAVE: "LEAVE",
  BRANCHES: "BRANCHES",
  VENDORS: "VENDORS",
  CUSTOMERS: "CUSTOMERS",
  LEADS: "LEADS",
  TECHNICIANS: "TECHNICIANS",
  DEPARTMENTS: "DEPARTMENTS",
  ROLES: "ROLES",
  PERFORMANCE: "PERFORMANCE",
  AUDIT: "AUDIT",
  SETTINGS: "SETTINGS",
  REMINDERS: "REMINDERS",
};

export const MODULE_LABELS = {
  [MODULE.TICKETS]: "Tickets",
  [MODULE.WARRANTY]: "Warranty",
  [MODULE.QUOTATIONS]: "Quotes",
  [MODULE.PURCHASE_ENQUIRY]: "Purchase Enquiry",
  [MODULE.PURCHASE_ORDERS]: "Purchase Orders",
  [MODULE.IRAVYA_PROCUREMENT]: "Iravya Procurement",
  [MODULE.CUSTOMER_POS]: "Customer POs",
  [MODULE.DELIVERY_CHALLANS]: "Delivery Challans",
  [MODULE.INVENTORY]: "Products",
  [MODULE.EXPENSES]: "Expenses",
  [MODULE.ATTENDANCE]: "Attendance",
  [MODULE.LEAVE]: "Leave",
  [MODULE.BRANCHES]: "Branches",
  [MODULE.VENDORS]: "Vendors",
  [MODULE.CUSTOMERS]: "Customers",
  [MODULE.LEADS]: "Leads",
  [MODULE.TECHNICIANS]: "Technicians / Employees",
  [MODULE.DEPARTMENTS]: "Department",
  [MODULE.ROLES]: "Roles and Permissions",
  [MODULE.PERFORMANCE]: "Performance",
  [MODULE.AUDIT]: "Audit",
  [MODULE.SETTINGS]: "Categories",
  [MODULE.REMINDERS]: "Reminders",
};

export const MODULE_ACTIONS = ["view", "create", "edit", "approve", "delete"];

const ACTION_KEY = {
  view: "canView",
  create: "canCreate",
  edit: "canEdit",
  approve: "canApprove",
  delete: "canDelete",
};

/**
 * Tracks whether the server matrix has been re-validated in this page session.
 * Module-scope so it survives route changes (each route mounts its own gate)
 * but resets on a full page load — where persisted stale grants must be
 * refreshed instead of trusted.
 */
let sessionValidatedOnce = false;

export function normalizeModulePermissions(raw) {
  if (!raw) return {};
  if (Array.isArray(raw)) {
    return Object.fromEntries(
      raw
        .filter((row) => row?.module)
        .map((row) => {
          const canCreate = Boolean(row.canCreate);
          const canEdit = Boolean(row.canEdit);
          const canApprove = Boolean(row.canApprove);
          return [
            row.module,
            {
              canView: Boolean(row.canView || canCreate || canEdit || canApprove),
              canCreate,
              canEdit,
              canApprove,
              canDelete: Boolean(row.canDelete),
            },
          ];
        }),
    );
  }
  if (typeof raw === "object") {
    // Resolved payload may nest under .grants or .modulePermissions
    if (raw.modulePermissions) return normalizeModulePermissions(raw.modulePermissions);
    if (raw.grants) return normalizeModulePermissions(raw.grants);
    return Object.fromEntries(
      Object.entries(raw).map(([module, row]) => {
        const canCreate = Boolean(row?.canCreate);
        const canEdit = Boolean(row?.canEdit);
        const canApprove = Boolean(row?.canApprove);
        return [
          module,
          {
            ...row,
            canView: Boolean(row?.canView || canCreate || canEdit || canApprove),
            canCreate,
            canEdit,
            canApprove,
            canDelete: Boolean(row?.canDelete),
          },
        ];
      }),
    );
  }
  return {};
}

/**
 * Unified module permission helpers for Admin + Technician portals.
 * Group role grants + per-person overrides come from login /me/permissions.
 */
export default function useModulePermission() {
  const dispatch = useDispatch();
  const token = useSelector((s) => s.auth?.token);
  const user = useSelector((s) => s.auth?.user);
  const isSystemAdmin = Boolean(user?.isSystemAdmin);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const isTechnician = user?.role === "TECHNICIAN";

  const [fetchPermissions] = useLazyGetMyPermissionsQuery();
  const needsValidation =
    !isSystemAdmin && (isTechnician || (isSuperAdmin && user?.orgRoleId));
  // Start in the "checking" state until the once-per-session server validation
  // settles, so the route gate never renders content (or a denial) built from
  // stale persisted grants. Sessions already validated within this page load
  // start ready instead.
  const [permissionsLoading, setPermissionsLoading] = useState(
    () => needsValidation && !sessionValidatedOnce,
  );
  const [permissionCheckResolved, setPermissionCheckResolved] = useState(false);
  const inFlight = useRef(false);

  const grantsMap = useMemo(
    () => normalizeModulePermissions(user?.modulePermissions),
    [user?.modulePermissions],
  );

  const hasUsableGrants = useMemo(
    () =>
      Object.values(grantsMap).some(
        (g) => g && (g.canView || g.canCreate || g.canEdit || g.canApprove),
      ),
    [grantsMap],
  );

  const permissionsReady =
    isSystemAdmin ||
    (!isSuperAdmin && !isTechnician) ||
    (user?.modulePermissions != null &&
      (hasUsableGrants || permissionCheckResolved)) ||
    (isSuperAdmin && !user?.orgRoleId);

  // Full-access users never need server validation — their grants cannot be
  // stale, so skip the fetch and the "Checking permissions…" spinner.
  const applyPermissions = useCallback(
    async ({ force = false } = {}) => {
      if (!token || (!isSuperAdmin && !isTechnician)) return;
      if (isSystemAdmin || (isSuperAdmin && !user?.orgRoleId)) {
        sessionValidatedOnce = true;
        return;
      }
      if (inFlight.current) return;
      const firstValidation = !sessionValidatedOnce;
      // Always re-validate from the server once per page session. Persisted
      // (redux-persist) grants can be stale — e.g. a module granted after the
      // user's last login — so the mount must not trust the local store.
      // After that, quiet mounts skip when usable grants already exist.
      if (!force && !firstValidation && user?.modulePermissions != null && hasUsableGrants) return;

      inFlight.current = true;
      let shouldMarkValidated = true;
      if (firstValidation) setPermissionsLoading(true);
      try {
        const res = await fetchPermissions().unwrap();
        const data = res?.data ?? res;
        const modulePermissions =
          data?.modulePermissions ??
          (data?.grants
            ? Object.entries(data.grants).map(([module, g]) => ({
                module,
                ...g,
              }))
            : user?.modulePermissions ?? []);
        dispatch(
          patchUser({
            departmentId: data?.departmentId ?? user?.departmentId ?? null,
            orgRoleId: data?.orgRoleId ?? user?.orgRoleId ?? null,
            orgRoleCode: data?.orgRoleCode ?? user?.orgRoleCode ?? null,
            orgRoleName: data?.orgRoleName ?? user?.orgRoleName ?? null,
            selfScoped: data?.selfScoped ?? isTechnician,
            modulePermissions,
            ...(data?.quotationCanCreate !== undefined
              ? {
                  quotationCanCreate: data.quotationCanCreate,
                  quotationCanEdit: data.quotationCanEdit,
                  quotationCanExport: data.quotationCanExport,
                }
              : {}),
          }),
        );
        setPermissionCheckResolved(true);
      } catch (error) {
        if (error?.status === 401 || error?.originalStatus === 401) {
          shouldMarkValidated = false;
          sessionValidatedOnce = false;
          setPermissionCheckResolved(false);
          return;
        }
        // Validation failed (e.g. a transient network error). Do not park the
        // route on a permanent "Checking permissions…" spinner — degrade to the
        // grants already in the store instead. The backend still re-checks
        // access on every API call, and the next session can recover.
        dispatch(
          patchUser({ modulePermissions: user?.modulePermissions ?? [] }),
        );
        setPermissionCheckResolved(true);
      } finally {
        inFlight.current = false;
        if (firstValidation) setPermissionsLoading(false);
        // Authentication failures must revalidate after the session recovers.
        sessionValidatedOnce = shouldMarkValidated;
      }
    },
    [
      token,
      isSystemAdmin,
      isSuperAdmin,
      isTechnician,
      user?.modulePermissions,
      user?.departmentId,
      user?.orgRoleId,
      user?.orgRoleName,
      hasUsableGrants,
      fetchPermissions,
      dispatch,
    ],
  );

  // Re-arm once-per-session validation ONLY when the validation context actually
  // changes mid-session (a different user logging in within the same tab, or an
  // org role being assigned/removed). On a plain route re-mount the context is
  // unchanged, so the session flag survives and the fetch effect below keeps
  // skipping the network round-trip. This MUST run before the applyPermissions
  // effect — React runs effects in definition order, so re-arming the
  // module-scope flag here first is what makes the fetch effect see a fresh
  // session and re-validate instead of trusting stale grants. Order is
  // load-bearing; do not move it below the fetch effect.
  const validationContext = `${user?.id ?? ""}:${needsValidation ? 1 : 0}`;
  const previousContextRef = useRef(validationContext);
  useEffect(() => {
    if (previousContextRef.current !== validationContext) {
      previousContextRef.current = validationContext;
      sessionValidatedOnce = false;
      setPermissionCheckResolved(false);
    }
    setPermissionsLoading(needsValidation && !sessionValidatedOnce);
  }, [validationContext, needsValidation]);

  useEffect(() => {
    void applyPermissions({ force: false });
  }, [applyPermissions]);

  // Refresh matrix on tab focus so role/override changes apply without re-login.
  useEffect(() => {
    if (!token || (!isSuperAdmin && !isTechnician)) return;
    const onFocus = () => {
      void applyPermissions({ force: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [token, isSuperAdmin, isTechnician, applyPermissions]);

  const can = useCallback(
    (module, action = "view") => {
      if (action === "delete") return isSystemAdmin;
      if (isSystemAdmin) return true;
      // Super Admin with no org role → full portal access (non-delete)
      if (isSuperAdmin && !user?.orgRoleId) return true;
      if (!module) return true;
      const grant = grantsMap[module];
      if (!grant) return false;
      const key = ACTION_KEY[action] || ACTION_KEY.view;
      return Boolean(grant[key]);
    },
    [isSystemAdmin, isSuperAdmin, user?.orgRoleId, grantsMap],
  );

  return {
    can,
    isSystemAdmin,
    isSuperAdmin,
    isTechnician,
    selfScoped: Boolean(user?.selfScoped ?? isTechnician),
    grantsMap,
    modulePermissions: user?.modulePermissions,
    permissionsLoading,
    permissionsReady,
    orgRoleId: user?.orgRoleId ?? null,
    orgRoleName: user?.orgRoleName ?? null,
    MODULE,
  };
}
