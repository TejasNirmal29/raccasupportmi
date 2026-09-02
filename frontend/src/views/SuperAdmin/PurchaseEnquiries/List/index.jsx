import React, { useMemo, useState } from "react";
import { Input, Button, Card, Flex, Select, Space, Tooltip } from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EyeOutlined,
  EditOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import { useNavigate, useLocation } from "react-router-dom";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import { PageEmpty } from "@components/PageStates";
import { useListPurchaseEnquiriesQuery } from "@redux/api/purchaseEnquiryApi";
import { useBranch } from "@contexts/BranchContext";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  ENQUIRY_STATUS_COLORS,
  ENQUIRY_STATUS_OPTIONS,
  formatEnquiryDate,
  isEnquiryEditable,
} from "../purchaseEnquiryUtils";
import { purchaseEnquiryBasePath, portalHomePath } from "@helpers/portalPaths";

const BRAND = "var(--brand, #701a40)";

export default function PurchaseEnquiryList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = purchaseEnquiryBasePath(pathname);
  const homePath = portalHomePath(pathname);
  const { branchQueryParam, membershipError } = useBranch();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.PURCHASE_ENQUIRY, "create");
  const canEdit = can(MODULE.PURCHASE_ENQUIRY, "edit");

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [status, setStatus] = useState(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const params = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      status,
      branchId: branchQueryParam,
    }),
    [page, limit, debouncedSearch, status, branchQueryParam],
  );

  const { data: response, isFetching } = useListPurchaseEnquiriesQuery(params, {
    skip: branchQueryParam === undefined || membershipError,
  });

  const rows = response?.data?.data ?? [];
  const meta = response?.data?.meta;
  const hasFilters = Boolean(search || status);

  const handleReset = () => {
    setSearch("");
    setStatus(undefined);
    setPage(1);
  };

  const columns = [
    {
      title: "Enquiry No",
      dataIndex: "enqNo",
      key: "enqNo",
      width: 140,
      render: (v) => v || "—",
    },
    {
      title: "Subject",
      dataIndex: "subject",
      key: "subject",
      render: (v) => v || "—",
    },
    {
      title: "Vendor",
      key: "vendor",
      render: (_, row) => row.vendor?.name || "—",
    },
    {
      title: "Branch",
      key: "branch",
      width: 140,
      render: (_, row) => row.branch?.name || "—",
    },
    {
      title: "Issue Date",
      dataIndex: "issueDate",
      key: "issueDate",
      width: 120,
      render: (v) => formatEnquiryDate(v),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (s) => <StatusTag status={s} colors={ENQUIRY_STATUS_COLORS} />,
    },
    {
      title: "Actions",
      key: "actions",
      width: 100,
      fixed: "right",
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space>
          <Tooltip title="View">
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              aria-label="View enquiry"
              onClick={() =>
                navigate(`${base}/${row.id}`)
              }
            />
          </Tooltip>
          {canEdit && isEnquiryEditable(row.status) && (
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label="Edit enquiry"
                onClick={() =>
                  navigate(`${base}/${row.id}/edit`)
                }
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title="Purchase Enquiries"
        subtitle="Vendor RFQs before purchase orders — pick products from the catalog"
        roleTag="Purchase Enquiries"
        backPath={homePath}
        extra={
          <PageActionBar>
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: BRAND, borderRadius: 8 }}
                onClick={() => navigate(`${base}/new`)}
              >
                New Enquiry
              </Button>
            )}
          </PageActionBar>
        }
      >
        <Flex vertical gap="middle">
          <FilterBar
            extra={
              hasFilters ? (
                <Button
                  type="link"
                  icon={<ClearOutlined />}
                  onClick={handleReset}
                >
                  Reset
                </Button>
              ) : null
            }
          >
            <Input
              placeholder="Search inquiry no or subject…"
              prefix={<SearchOutlined />}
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
              options={ENQUIRY_STATUS_OPTIONS}
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
          </FilterBar>

          {membershipError ? (
            <PageEmpty
              title="No branch assigned"
              description="Contact an administrator to get branch access."
            />
          ) : (
            <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
              <DataTable
                dataSource={rows}
                columns={columns}
                meta={meta}
                loading={isFetching}
                onChange={(p, l) => {
                  setPage(p);
                  setLimit(l);
                }}
                onRow={(row) => ({
                  onClick: () =>
                    navigate(`${base}/${row.id}`),
                  style: { cursor: "pointer" },
                })}
              />
            </Card>
          )}
        </Flex>
      </PageShell>
    </AppLayout>
  );
}
