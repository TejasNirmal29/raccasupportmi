import React, { useMemo } from "react";
import { Table } from "antd";
import { CheckCircleOutlined, ShareAltOutlined } from "@ant-design/icons";
import {
  EXPENSE_ASSIGNMENT_ACTION_LABELS,
  EXPENSE_STATUS_LABELS,
} from "@constants/expenseWorkflow";
import { SCard, formatDateTime } from "./shared";

export default function TimelinePanel({ expense, brand = "#1a3a70" }) {
  const historyRows = useMemo(
    () => expense.statusHistory ?? [],
    [expense.statusHistory],
  );
  const eventRows = useMemo(
    () => expense.assignmentEvents ?? [],
    [expense.assignmentEvents],
  );

  return (
    <>
      <SCard brand={brand} icon={<ShareAltOutlined />} title="Assignment timeline">
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={eventRows}
          locale={{ emptyText: "No assignment events yet." }}
          columns={[
            {
              title: "Action",
              dataIndex: "action",
              render: (v) => EXPENSE_ASSIGNMENT_ACTION_LABELS[v] ?? v,
            },
            { title: "By", dataIndex: "actorName", render: (v) => v || "—" },
            {
              title: "To",
              render: (_, row) =>
                row.toUser?.name || row.toTech?.fullName || "—",
            },
            {
              title: "When",
              dataIndex: "createdAt",
              render: formatDateTime,
            },
            {
              title: "Note",
              dataIndex: "note",
              render: (v) => v || "—",
            },
          ]}
        />
      </SCard>

      <SCard brand={brand} icon={<CheckCircleOutlined />} title="Status history">
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={historyRows}
          locale={{ emptyText: "No status history yet." }}
          columns={[
            {
              title: "From",
              dataIndex: "fromStatus",
              render: (v) => EXPENSE_STATUS_LABELS[v] ?? v ?? "—",
            },
            {
              title: "To",
              dataIndex: "toStatus",
              render: (v) => EXPENSE_STATUS_LABELS[v] ?? v,
            },
            {
              title: "By",
              dataIndex: "changedByName",
              render: (v) => v || "—",
            },
            {
              title: "When",
              dataIndex: "createdAt",
              render: formatDateTime,
            },
            {
              title: "Note",
              dataIndex: "note",
              render: (v) => v || "—",
            },
          ]}
        />
      </SCard>
    </>
  );
}
