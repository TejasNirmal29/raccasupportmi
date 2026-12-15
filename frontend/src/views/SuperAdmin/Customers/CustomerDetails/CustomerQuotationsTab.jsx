import React from "react";
import { useNavigate } from "react-router-dom";
import { Table, Button, Empty, Spin } from "antd";
import { useListQuotationsQuery } from "@redux/api/quotationApi";
import { QuotationStatusBadge, formatInr } from "@views/SuperAdmin/Quotations/design";
import { formatQuotationDate } from "@views/SuperAdmin/Quotations/quotationUtils";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import useQuotationBasePath from "@hooks/useQuotationBasePath";

const BRAND = "#701A40";

export default function CustomerQuotationsTab({ customerId }) {
  const navigate = useNavigate();
  const quotationBase = useQuotationBasePath();
  const { can } = useModulePermission();
  const canCreateQuotation = can(MODULE.QUOTATIONS, "create");
  const { data: response, isFetching } = useListQuotationsQuery({
    customerId,
    page: 1,
    limit: 50,
  });

  const rows = response?.data?.data ?? [];

  const columns = [
    {
      title: "Quote No",
      dataIndex: "quoteNo",
      render: (v, row) => (
        <Button type="link" onClick={() => navigate(`${quotationBase}/${row.id}`)}>
          {v}
        </Button>
      ),
    },
    {
      title: "Date",
      dataIndex: "issueDate",
      render: (d) => formatQuotationDate(d),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (s) => <QuotationStatusBadge status={s} />,
    },
    {
      title: "Grand Total",
      dataIndex: "grandTotal",
      align: "right",
      render: formatInr,
    },
    {
      title: "Valid Until",
      dataIndex: "validUntil",
      render: (d) => formatQuotationDate(d),
    },
  ];

  if (isFetching) {
    return <Spin style={{ display: "block", margin: "40px auto" }} />;
  }

  if (rows.length === 0) {
    return (
      <Empty description="No quotations for this customer">
        {canCreateQuotation && (
          <Button
            type="primary"
            style={{ background: BRAND }}
            onClick={() => navigate(`${quotationBase}/create`)}
          >
            Create quotation
          </Button>
        )}
      </Empty>
    );
  }

  return (
    <Table
      rowKey="id"
      size="small"
      columns={columns}
      dataSource={rows}
      pagination={false}
    />
  );
}
