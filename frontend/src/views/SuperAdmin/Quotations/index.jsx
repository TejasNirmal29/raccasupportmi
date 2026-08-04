import React, { useState } from "react";
import { Table, Button, Tag, Input, Select, Space, DatePicker } from "antd";
import { PlusOutlined, EyeOutlined, EditOutlined, SettingOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useListQuotationsQuery,
} from "@redux/api/quotationApi";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import QuotationExportButtons from "./QuotationExportButtons";
import {
  formatQuotationCurrency,
  formatQuotationDate,
  toQuotationDatePayload,
  QUOTATION_STATUS_COLORS,
  QUOTATION_STATUS_OPTIONS,
  QUOTATION_DATE_FORMAT,
} from "./quotationUtils";

const { RangePicker } = DatePicker;

const renderEmpty = (v) => (v == null || v === "" ? "—" : v);

export default function QuotationList() {
  const navigate = useNavigate();
  const perms = useQuotationPermissions();
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [status, setStatus] = useState(undefined);
  const [dateRange, setDateRange] = useState(null);
  const [page, setPage] = useState(1);

  const { data: response, isLoading, isFetching } = useListQuotationsQuery({
    page,
    limit: 25,
    search: debouncedSearch || undefined,
    status,
    dateFrom: dateRange?.[0] ? toQuotationDatePayload(dateRange[0]) : undefined,
    dateTo: dateRange?.[1] ? toQuotationDatePayload(dateRange[1]) : undefined,
  });

  const rows = response?.data?.data ?? [];
  const total = response?.data?.total ?? 0;

  return (
    <AppLayout>
      <PageShell
        title="Quotations"
        subtitle="Create and manage sales quotations"
        roleTag="Sales"
        backPath="/super-admin/home"
        extra={
          <Space wrap>
            {perms.isSystemAdmin && (
              <Button
                icon={<SettingOutlined />}
                onClick={() => navigate("/super-admin/quotations/settings")}
              >
                Settings
              </Button>
            )}
            {perms.canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate("/super-admin/quotations/create")}
                style={{ background: "#701a40" }}
              >
                New Quotation
              </Button>
            )}
          </Space>
        }
      >
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            placeholder="Search by quote no or customer"
            allowClear
            style={{ width: 280 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            allowClear
            placeholder="Status"
            style={{ width: 160 }}
            options={QUOTATION_STATUS_OPTIONS}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
          <RangePicker
            value={dateRange}
            format={QUOTATION_DATE_FORMAT}
            onChange={(range) => {
              setDateRange(range);
              setPage(1);
            }}
            allowClear
            style={{ width: 260 }}
          />
        </Space>

        <Table
          rowKey="id"
          loading={isLoading || isFetching}
          dataSource={rows}
          scroll={{ x: 960 }}
          pagination={{
            current: page,
            pageSize: 25,
            total,
            showSizeChanger: false,
            showTotal: (t) => `${t} quotation${t === 1 ? "" : "s"}`,
            onChange: (p) => setPage(p),
          }}
          columns={[
            {
              title: "Quote No",
              dataIndex: "quoteNo",
              width: 140,
              render: renderEmpty,
            },
            {
              title: "Customer",
              render: (_, row) => renderEmpty(row.customer?.companyName),
            },
            {
              title: "Issue Date",
              dataIndex: "issueDate",
              width: 120,
              render: (d) => (d ? formatQuotationDate(d) : renderEmpty(d)),
            },
            {
              title: "Valid Until",
              dataIndex: "validUntil",
              width: 120,
              render: (d) => (d ? formatQuotationDate(d) : renderEmpty(d)),
            },
            {
              title: "Grand Total",
              dataIndex: "grandTotal",
              width: 140,
              render: formatQuotationCurrency,
            },
            {
              title: "Status",
              dataIndex: "status",
              width: 110,
              render: (s) => (
                <Tag color={QUOTATION_STATUS_COLORS[s] ?? "default"}>{s}</Tag>
              ),
            },
            {
              title: "Actions",
              fixed: "right",
              width: 280,
              render: (_, row) => (
                <Space wrap size="small">
                  <Button
                    size="small"
                    icon={<EyeOutlined />}
                    onClick={() => navigate(`/super-admin/quotations/${row.id}`)}
                  >
                    View
                  </Button>
                  {perms.canEdit && (
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() =>
                        navigate(`/super-admin/quotations/${row.id}/edit`)
                      }
                    >
                      Edit
                    </Button>
                  )}
                  {perms.canExport && (
                    <QuotationExportButtons
                      quotationId={row.id}
                      quoteNo={row.quoteNo}
                      issueDate={row.issueDate}
                      customerName={row.customer?.companyName}
                      size="small"
                    />
                  )}
                </Space>
              ),
            },
          ]}
        />
      </PageShell>
    </AppLayout>
  );
}
