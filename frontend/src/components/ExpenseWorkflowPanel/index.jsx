import React from "react";
import { Space } from "antd";
import ClaimProgress from "./ClaimProgress";
import ThreadPanel from "./ThreadPanel";
import TimelinePanel from "./TimelinePanel";

export { useExpenseActorFlags, getWorkflowFlags } from "./flags";
export { default as ExpenseWorkflowActions } from "./WorkflowActions";

export default function ExpenseWorkflowPanel({
  expense,
  brand = "#1a3a70",
}) {
  if (!expense) return null;

  return (
    <Space direction="vertical" size={14} style={{ width: "100%" }}>
      <ClaimProgress expense={expense} brand={brand} />
      <ThreadPanel expense={expense} brand={brand} />
      <TimelinePanel expense={expense} brand={brand} />
    </Space>
  );
}
