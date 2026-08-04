import React from "react";
import { Skeleton, Card } from "antd";
import { Q } from "./tokens";

export function QuotationListSkeleton({ rows = 5 }) {
  return (
    <Card style={{ borderRadius: Q.radius }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} active paragraph={{ rows: 1 }} style={{ marginBottom: 12 }} />
      ))}
    </Card>
  );
}
