// src/components/BranchCreateBanner/index.jsx
//
// Small heads-up shown on create forms when the user is viewing "All
// branches" — clarifies which branch the new record will actually be
// created under (createBranchId), since the record itself always needs a
// concrete branch even when the list view is scoped to "all".
import React from "react";
import { Alert } from "antd";
import { useBranch } from "@contexts/BranchContext";

export default function BranchCreateBanner({ style }) {
  const { selectedBranchId, canViewAll, createBranchId, branches } =
    useBranch();

  if (selectedBranchId || !canViewAll) return null;

  const branch = branches.find((b) => b.id === createBranchId);

  return (
    <Alert
      type="info"
      showIcon
      message={
        branch
          ? `Viewing "All branches" — this will be created under ${branch.name}${branch.code ? ` (${branch.code})` : ""}. Switch branches in the header to change this.`
          : "Viewing \"All branches\" — select a specific branch in the header to choose where this is created."
      }
      style={{ marginBottom: 16, borderRadius: 8, ...style }}
    />
  );
}
