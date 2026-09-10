// src/contexts/BranchContext.jsx
//
// Branch-wise UX context — ported from CRMMI's BranchContext but simplified
// for RaccaSupportMi's single-tenant (NO organizationId) model.
//
// GET /branches/me returns { branches, primaryBranchId, defaultBranchId, canViewAll }.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { useGetMyBranchesQuery } from "@redux/api/branchesApi";

const BranchContext = createContext(null);

const STORAGE_KEY = "raccasupportmi:branch";
const EMPTY_BRANCHES = [];
const EMPTY_IDS = [];

export function BranchProvider({ children }) {
  const { token, user } = useSelector((state) => state.auth ?? {});
  const { pathname } = useLocation();
  const isAuthenticated = Boolean(token && user);
  const isPublicForm =
    pathname.startsWith("/forms/") || pathname.startsWith("/l/");

  const { data: response, isLoading, isFetching, refetch } =
    useGetMyBranchesQuery(undefined, {
      skip: !isAuthenticated || isPublicForm,
    });

  const meData = response?.data;
  const branches = meData?.branches ?? EMPTY_BRANCHES;
  const canViewAll = Boolean(meData?.canViewAll);
  const primaryBranchId = meData?.primaryBranchId ?? null;
  const defaultBranchId = meData?.defaultBranchId ?? null;
  const membershipBranchIds = meData?.membershipBranchIds ?? EMPTY_IDS;

  const [selectedBranchId, setSelectedBranchIdState] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setHydrated(false);
      setSelectedBranchIdState(null);
      return;
    }
    if (!meData) return;

    const stored = localStorage.getItem(STORAGE_KEY);
    const allowedIds = new Set(branches.map((b) => b.id));

    let next = null;
    if (stored === "all" && canViewAll) {
      next = null;
    } else if (stored && allowedIds.has(stored)) {
      next = stored;
    } else if (primaryBranchId && allowedIds.has(primaryBranchId)) {
      next = primaryBranchId;
    } else if (defaultBranchId && allowedIds.has(defaultBranchId)) {
      next = defaultBranchId;
    } else {
      next = branches[0]?.id ?? null;
    }

    setSelectedBranchIdState(next);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, meData, canViewAll]);

  const setSelectedBranchId = useCallback(
    (id) => {
      if (id === null || id === "all") {
        if (!canViewAll) return;
        localStorage.setItem(STORAGE_KEY, "all");
        setSelectedBranchIdState(null);
        return;
      }
      localStorage.setItem(STORAGE_KEY, id);
      setSelectedBranchIdState(id);
    },
    [canViewAll],
  );

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  );

  /** Query param for list APIs: concrete id, "all", or undefined until hydrated. */
  const branchQueryParam = useMemo(() => {
    if (!hydrated) return undefined;
    if (selectedBranchId) return selectedBranchId;
    if (canViewAll) return "all";
    return undefined;
  }, [hydrated, selectedBranchId, canViewAll]);

  /** Concrete branch for create forms — never "all". */
  const createBranchId = useMemo(() => {
    if (selectedBranchId) return selectedBranchId;
    return primaryBranchId || defaultBranchId || branches[0]?.id || null;
  }, [selectedBranchId, primaryBranchId, defaultBranchId, branches]);

  // User has no branch memberships and can't view all — lists should stop
  // skipping forever and show an empty state instead ("contact an admin").
  const membershipError = Boolean(
    hydrated && !canViewAll && branches.length === 0,
  );

  const value = useMemo(
    () => ({
      branches,
      selectedBranchId,
      selectedBranch,
      setSelectedBranchId,
      canViewAll,
      primaryBranchId,
      defaultBranchId,
      membershipBranchIds,
      branchQueryParam,
      createBranchId,
      hydrated,
      membershipError,
      isLoading: isLoading || isFetching,
      refetch,
    }),
    [
      branches,
      selectedBranchId,
      selectedBranch,
      setSelectedBranchId,
      canViewAll,
      primaryBranchId,
      defaultBranchId,
      membershipBranchIds,
      branchQueryParam,
      createBranchId,
      hydrated,
      membershipError,
      isLoading,
      isFetching,
      refetch,
    ],
  );

  return (
    <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
  );
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) {
    return {
      branches: [],
      selectedBranchId: null,
      selectedBranch: null,
      setSelectedBranchId: () => {},
      canViewAll: false,
      primaryBranchId: null,
      defaultBranchId: null,
      membershipBranchIds: [],
      branchQueryParam: undefined,
      createBranchId: null,
      hydrated: false,
      membershipError: false,
      isLoading: false,
      refetch: () => {},
    };
  }
  return ctx;
}

// Alias kept for parity with CRMMI naming — same hook.
export const useBranchContext = useBranch;

export default BranchContext;
