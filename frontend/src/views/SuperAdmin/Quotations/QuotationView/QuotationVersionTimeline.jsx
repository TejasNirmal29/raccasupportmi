import React, { useState } from "react";
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Drawer,
  Empty,
  Space,
  Spin,
  Table,
  Tag,
  Timeline,
  Typography,
} from "antd";
import {
  HistoryOutlined,
  EyeOutlined,
  SwapOutlined,
  InboxOutlined,
} from "@ant-design/icons";
import {
  useGetQuotationTimelineQuery,
  useLazyGetQuotationVersionSnapshotQuery,
} from "@redux/api/quotationApi";
import { formatQuotationCurrency, formatQuotationDate } from "../quotationUtils";

const { Text } = Typography;

const CHANGE_TYPE_LABELS = {
  CREATE: { label: "Created", color: "blue" },
  UPDATE: { label: "Updated", color: "geekblue" },
  REVISE: { label: "Revised", color: "purple" },
  BACKFILL: { label: "Backfill baseline", color: "gold" },
};

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function QuotationVersionTimeline({ quotationId }) {
  const { data, isLoading, isError, refetch } = useGetQuotationTimelineQuery(
    quotationId,
    { skip: !quotationId },
  );
  const [
    fetchSnapshot,
    { data: snapshotRes, isFetching: snapshotLoading, isError: snapshotError },
  ] = useLazyGetQuotationVersionSnapshotQuery();
  const [selectedVersion, setSelectedVersion] = useState(null);

  const entries = data?.data ?? [];
  const versionDetail = snapshotRes?.data ?? null;
  const snapshot = versionDetail?.snapshot ?? null;

  const grandTotal = Number(snapshot?.totals?.grandTotal ?? 0);
  const buybackTotal = Number(snapshot?.totals?.buybackTotal ?? 0);
  const payableAmount =
    buybackTotal > grandTotal
      ? 0
      : Number(snapshot?.totals?.payableAmount ?? 0);
  const excessCredit = buybackTotal > grandTotal ? buybackTotal - grandTotal : 0;

  const openSnapshot = (entry) => {
    setSelectedVersion(entry);
    fetchSnapshot({ id: quotationId, versionId: entry.id });
  };

  const closeDrawer = () => {
    setSelectedVersion(null);
  };

  const lineColumns = [
    {
      title: "Item",
      dataIndex: "description",
      key: "description",
      render: (val, row) => (
        <div>
          <Text strong>{val}</Text>
          {row.internalNote ? (
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Internal: {row.internalNote}
              </Text>
            </div>
          ) : null}
        </div>
      ),
    },
    { title: "Qty", dataIndex: "quantity", key: "quantity", width: 70 },
    {
      title: "Unit Price",
      dataIndex: "unitPrice",
      key: "unitPrice",
      width: 110,
      render: (v) => formatQuotationCurrency(v),
    },
    ...(snapshot?.lineItems?.some((li) => "purchasePrice" in li)
      ? [
          {
            title: "Purchase",
            dataIndex: "purchasePrice",
            key: "purchasePrice",
            width: 110,
            render: (v) =>
              v !== null && v !== undefined ? formatQuotationCurrency(v) : "—",
          },
        ]
      : []),
    {
      title: "Total",
      dataIndex: "lineTotal",
      key: "lineTotal",
      width: 110,
      render: (v) => formatQuotationCurrency(v),
    },
  ];

  const buybackColumns = [
    { title: "Buyback Item", dataIndex: "productName", key: "productName" },
    { title: "Qty", dataIndex: "quantity", key: "quantity", width: 70 },
    {
      title: "Credit",
      dataIndex: "totalCost",
      key: "totalCost",
      width: 110,
      render: (v) => `-${formatQuotationCurrency(Math.abs(Number(v ?? 0)))}`,
    },
    {
      title: "Status",
      dataIndex: "collectionStatus",
      key: "collectionStatus",
      width: 110,
      render: (v) => <Tag color={v === "COLLECTED" ? "green" : "default"}>{v}</Tag>,
    },
  ];

  return (
    <>
      <Card
        title={
          <Space>
            <HistoryOutlined />
            <span>Version & Activity Timeline</span>
          </Space>
        }
        size="small"
        style={{ marginTop: 16 }}
      >
        {isLoading ? (
          <div style={{ padding: 24, textAlign: "center" }}>
            <Spin />
          </div>
        ) : isError ? (
          <Alert
            type="error"
            showIcon
            message="Failed to load quotation timeline"
            action={
              <Button size="small" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : entries.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No timeline events yet"
          />
        ) : (
          <Timeline
            items={entries.map((entry) => {
              if (entry.kind === "version") {
                const meta =
                  CHANGE_TYPE_LABELS[entry.changeType] ?? {
                    label: entry.changeType,
                    color: "default",
                  };
                return {
                  key: `v-${entry.id}`,
                  color: entry.changeType === "BACKFILL" ? "orange" : "blue",
                  children: (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <Space wrap size={6}>
                          <Tag color={meta.color}>
                            v{entry.versionNumber} · {meta.label}
                          </Tag>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {formatDateTime(entry.createdAt)}
                          </Text>
                        </Space>
                        <div style={{ marginTop: 2 }}>
                          <Text style={{ fontSize: 13 }}>
                            {entry.summary || `Snapshot v${entry.versionNumber}`}
                            {entry.actorName ? ` · ${entry.actorName}` : ""}
                          </Text>
                        </div>
                        {entry.changeType === "BACKFILL" ? (
                          <div>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              Current-state snapshot captured at rollout; not
                              necessarily the original revision-time state.
                            </Text>
                          </div>
                        ) : null}
                      </div>
                      <Button
                        size="small"
                        icon={<EyeOutlined />}
                        aria-label={`View snapshot for version v${entry.versionNumber}`}
                        onClick={() => openSnapshot(entry)}
                      >
                        View snapshot
                      </Button>
                    </div>
                  ),
                };
              }

              if (entry.kind === "status") {
                return {
                  key: `s-${entry.id}`,
                  dot: <SwapOutlined style={{ fontSize: 13 }} />,
                  children: (
                    <div>
                      <Space wrap size={6}>
                        <Tag>Status</Tag>
                        <Text style={{ fontSize: 13 }}>
                          {entry.fromStatus
                            ? `${entry.fromStatus} → ${entry.toStatus}`
                            : entry.toStatus}
                        </Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {formatDateTime(entry.createdAt)}
                        </Text>
                      </Space>
                      {entry.note || entry.actorName ? (
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {[entry.note, entry.actorName]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        </div>
                      ) : null}
                    </div>
                  ),
                };
              }

              return {
                key: `b-${entry.id}`,
                dot: <InboxOutlined style={{ fontSize: 13 }} />,
                color: entry.toStatus === "COLLECTED" ? "green" : "gray",
                children: (
                  <div>
                    <Space wrap size={6}>
                      <Tag color="cyan">
                        {entry.isBaseline ? "Buyback baseline" : "Buyback"}
                      </Tag>
                      <Text style={{ fontSize: 13 }}>
                        {entry.productName}:{" "}
                        {entry.fromStatus
                          ? `${entry.fromStatus} → ${entry.toStatus}`
                          : entry.toStatus}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {formatDateTime(entry.createdAt)}
                      </Text>
                    </Space>
                    {entry.actorName ? (
                      <div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {entry.actorName}
                        </Text>
                      </div>
                    ) : null}
                  </div>
                ),
              };
            })}
          />
        )}
      </Card>

      <Drawer
        title={
          selectedVersion
            ? `Version v${selectedVersion.versionNumber} (${selectedVersion.changeType}) — Read-only`
            : "Snapshot"
        }
        placement="right"
        width={680}
        open={Boolean(selectedVersion)}
        onClose={closeDrawer}
      >
        {snapshotLoading ? (
          <div style={{ padding: 32, textAlign: "center" }}>
            <Spin />
          </div>
        ) : snapshotError ? (
          <Alert
            type="error"
            showIcon
            message="Failed to load version snapshot"
          />
        ) : !snapshot ? (
          <Empty description="Snapshot unavailable" />
        ) : (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            {versionDetail?.changeType === "BACKFILL" ? (
              <Alert
                type="info"
                showIcon
                message={`Rollout baseline captured on ${formatDateTime(versionDetail.createdAt)}`}
                description="This is a current-state snapshot captured at rollout, not a reconstructed historical revision."
              />
            ) : null}

            <Descriptions size="small" bordered column={2}>
              <Descriptions.Item label="Quote No">
                {snapshot.header?.quoteNo ?? "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                {snapshot.header?.status ?? "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Issue Date">
                {formatQuotationDate(snapshot.header?.issueDate)}
              </Descriptions.Item>
              <Descriptions.Item label="Valid Until">
                {formatQuotationDate(snapshot.header?.validUntil)}
              </Descriptions.Item>
              <Descriptions.Item label="Subtotal">
                {formatQuotationCurrency(snapshot.totals?.subtotal)}
              </Descriptions.Item>
              <Descriptions.Item label="Tax Total">
                {formatQuotationCurrency(snapshot.totals?.taxTotal)}
              </Descriptions.Item>
              <Descriptions.Item label="Grand Total">
                {formatQuotationCurrency(snapshot.totals?.grandTotal)}
              </Descriptions.Item>
              {buybackTotal > 0 ? (
                <Descriptions.Item label="Buyback Credit">
                  -{formatQuotationCurrency(buybackTotal)}
                </Descriptions.Item>
              ) : null}
              <Descriptions.Item label="Payable Amount">
                {formatQuotationCurrency(payableAmount)}
              </Descriptions.Item>
              {excessCredit > 0 ? (
                <Descriptions.Item label="Customer Credit / Refund Due">
                  {formatQuotationCurrency(excessCredit)}
                </Descriptions.Item>
              ) : null}
            </Descriptions>

            <Table
              aria-label="Snapshot line items"
              size="small"
              rowKey={(r, i) => r.id || `li-${i}`}
              columns={lineColumns}
              dataSource={snapshot.lineItems ?? []}
              pagination={false}
              scroll={{ x: true }}
            />

            {(snapshot.buybacks?.length ?? 0) > 0 ? (
              <Table
                aria-label="Snapshot buybacks"
                size="small"
                rowKey={(r, i) => r.id || `bb-${i}`}
                columns={buybackColumns}
                dataSource={snapshot.buybacks}
                pagination={false}
                scroll={{ x: true }}
              />
            ) : null}
          </Space>
        )}
      </Drawer>
    </>
  );
}
