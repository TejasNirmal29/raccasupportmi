import React, { useMemo, useState } from "react";
import { Button, Card, Flex, Input, Select, Tag } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useListIravyaProcurementRequestsQuery } from "@redux/api/iravyaProcurementApi";

const STATUS_LABELS = {
  SENT_TO_RIPL: "Needs offer",
  RESPONSE_RECEIVED: "Offers sent",
  OFFER_SELECTED: "Tier selected",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};
const STATUS_COLORS = { SENT_TO_RIPL: "cyan", RESPONSE_RECEIVED: "purple", OFFER_SELECTED: "geekblue", IN_PROGRESS: "processing", COMPLETED: "green" };

export default function IravyaProcurementList() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState();
  const { data: response, isFetching } = useListIravyaProcurementRequestsQuery();
  const requests = response?.data ?? [];
  const rows = useMemo(() => requests.filter((row) => {
    const query = search.trim().toLowerCase();
    const matchesStatus = !status || row.status === status;
    const matchesSearch = !query || [row.requestCode, row.customerName, row.title, row.industry]
      .some((value) => String(value ?? "").toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  }), [requests, search, status]);

  const openRequest = (id) => navigate(`/super-admin/iravya-procurement/${id}`);
  const columns = [
    { title: "Request", dataIndex: "requestCode", key: "requestCode", width: 150 },
    { title: "Customer", dataIndex: "customerName", key: "customerName" },
    { title: "Request title", dataIndex: "title", key: "title", ellipsis: true },
    { title: "Industry", dataIndex: "industry", key: "industry", width: 150 },
    { title: "Received", dataIndex: "createdAt", key: "createdAt", width: 150, render: (value) => value ? dayjs(value).format("DD MMM YYYY, h:mm A") : "—" },
    { title: "Tier", dataIndex: "selectedTier", key: "selectedTier", width: 90, render: (value) => value || "—" },
    { title: "Status", dataIndex: "status", key: "status", width: 150, render: (value) => <Tag color={STATUS_COLORS[value] ?? "default"}>{STATUS_LABELS[value] ?? value}</Tag> },
    { title: "Action", key: "actions", width: 90, render: (_, row) => <Button type="link" onClick={() => openRequest(row.id)}>Open</Button> },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Iravya Procurement"
        subtitle="Review approved Bidmi requests and prepare service tier offers for RIPL."
        backPath="/super-admin/home"
        roleTag="RIPL"
      >
        <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
          <DataTable
            rowKey="id"
            columns={columns}
            dataSource={rows}
            loading={isFetching}
            onRow={(row) => ({ onClick: () => openRequest(row.id), style: { cursor: "pointer" } })}
            topContent={(
              <Flex gap={10} wrap style={{ padding: 16, borderBottom: "1px solid var(--border-subtle)" }}>
                <Input
                  allowClear
                  prefix={<SearchOutlined />}
                  placeholder="Search request or customer"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  style={{ width: 300, maxWidth: "100%" }}
                />
                <Select
                  allowClear
                  placeholder="Filter by status"
                  value={status}
                  onChange={setStatus}
                  style={{ width: 190 }}
                  options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </Flex>
            )}
          />
        </Card>
      </PageShell>
    </AppLayout>
  );
}
