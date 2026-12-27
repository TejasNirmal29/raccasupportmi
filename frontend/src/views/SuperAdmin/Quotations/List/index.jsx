import React, { useMemo, useState } from "react";
import {
  Input,
  Button,
  Flex,
  Popconfirm,
  Select,
  Typography,
  Dropdown,
  DatePicker,
  Space,
  Card,
  Modal,
  Tooltip,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  MoreOutlined,
  FilterFilled,
  ClearOutlined,
} from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDebounce } from "use-debounce";
import DataTable from "@components/DataTable";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import {
  useListQuotationsQuery,
  useDeleteQuotationMutation,
  useDuplicateQuotationMutation,
  useBulkDeleteQuotationsMutation,
  useBulkUpdateQuotationStatusMutation,
  useGetQuotationSettingsQuery,
} from "@redux/api/quotationApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import QuotationLayout from "../QuotationLayout";
import QuotationExportButtons from "../QuotationExportButtons";
import {
  formatQuotationDate,
  toQuotationDatePayload,
  QUOTATION_DATE_FORMAT,
  canEditQuotationRecord,
} from "../quotationUtils";
import {
  QuotationStatusBadge,
  QuotationEmptyState,
  formatInr,
} from "../design";
import useQuotationBasePath from "@hooks/useQuotationBasePath";
import { useBranch } from "@contexts/BranchContext";
import FilterBar from "@components/FilterBar";
import PageActionBar from "@components/PageActionBar";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const BRAND = "#701a40";

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Completed" },
  { value: "ACCEPTED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "EXPIRED", label: "Expired" },
  { value: "CONVERTED", label: "Converted" },
  { value: "CLOSED", label: "Closed" },
];

export default function QuotationList() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const perms = useQuotationPermissions();
  const base = useQuotationBasePath();
  const { branchQueryParam, membershipError, selectedBranch } = useBranch();
  const [searchParams] = useSearchParams();
  const statusFromUrl = searchParams.get("status") || undefined;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(statusFromUrl);
  const [dateRange, setDateRange] = useState(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [debouncedSearch] = useDebounce(search, 600);
  const [pagination, setPagination] = useState({ page: 1, limit: 10 });
  const { data: settingsRes } = useGetQuotationSettingsQuery();
  const gstEnabled = settingsRes?.data?.gstEnabled !== false;

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      status,
      dateFrom: dateRange?.[0]
        ? toQuotationDatePayload(dateRange[0])
        : undefined,
      dateTo: dateRange?.[1]
        ? toQuotationDatePayload(dateRange[1])
        : undefined,
      page: pagination.page,
      limit: pagination.limit,
      branchId: branchQueryParam,
    }),
    [debouncedSearch, status, dateRange, pagination, branchQueryParam],
  );

  const { data: response, isFetching } = useListQuotationsQuery(queryParams, {
    skip: branchQueryParam === undefined || membershipError,
  });
  const [deleteQuotation] = useDeleteQuotationMutation();
  const [duplicateQuotation] = useDuplicateQuotationMutation();
  const [bulkDelete] = useBulkDeleteQuotationsMutation();
  const [bulkStatus] = useBulkUpdateQuotationStatusMutation();

  const rows = response?.data?.data ?? [];
  const total = response?.data?.total ?? 0;
  const canDelete = perms.canDelete;

  const hasFilters = Boolean(
    search || status || (dateRange && dateRange.length),
  );

  const resetFilters = () => {
    setSearch("");
    setStatus(undefined);
    setDateRange(null);
    setSelectedRowKeys([]);
    setPagination((p) => ({ ...p, page: 1 }));
  };

  const handleDelete = async (id) => {
    try {
      await deleteQuotation(id).unwrap();
      notify("success", { message: "Quotation deleted" });
    } catch {
      notify("error", { message: "Failed to delete quotation" });
    }
  };

  const confirmDelete = (id, quoteNo) => {
    Modal.confirm({
      title: "Delete quotation?",
      content: `This will permanently delete ${quoteNo ?? "this quotation"}.`,
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: () => handleDelete(id),
    });
  };

  const handleDuplicate = async (id) => {
    try {
      const res = await duplicateQuotation(id).unwrap();
      notify("success", { message: "Duplicated as a new draft" });
      navigate(`${base}/${res.data.id}/edit`);
    } catch {
      notify("error", { message: "Failed to duplicate" });
    }
  };

  const handleBulkDelete = async () => {
    try {
      await bulkDelete({ ids: selectedRowKeys }).unwrap();
      setSelectedRowKeys([]);
      notify("success", { message: "Selected quotations deleted" });
    } catch {
      notify("error", { message: "Bulk delete failed" });
    }
  };

  const handleBulkComplete = async () => {
    if (!selectedRowKeys.length) return;
    const draftIds = rows
      .filter(
        (row) =>
          selectedRowKeys.includes(row.id) &&
          row.status === "DRAFT" &&
          canEditQuotationRecord(row),
      )
      .map((row) => row.id);
    if (!draftIds.length) {
      notify("error", {
        message: "Could not mark as Completed",
        description: "Select Draft quotations only.",
      });
      return;
    }
    try {
      const res = await bulkStatus({
        ids: draftIds,
        status: "SENT",
      }).unwrap();
      const updated = res?.data?.updated ?? 0;
      const failed = res?.data?.failed ?? 0;
      setSelectedRowKeys([]);
      if (updated < 1) {
        notify("error", {
          message: "Could not mark as Completed",
          description:
            "Only Draft quotations with line items can be marked Completed.",
        });
        return;
      }
      notify("success", {
        message:
          updated === 1
            ? "Status updated to Completed"
            : `${updated} quotations marked Completed`,
        description:
          failed > 0
            ? `${failed} quotation(s) could not be updated.`
            : draftIds.length < selectedRowKeys.length
              ? "Non-draft selections were skipped."
              : undefined,
      });
    } catch (err) {
      notify("error", {
        message: "Bulk status update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleMarkCompleted = async (id) => {
    try {
      const res = await bulkStatus({ ids: [id], status: "SENT" }).unwrap();
      const updated = res?.data?.updated ?? 0;
      if (updated < 1) {
        notify("error", {
          message: "Could not mark as Completed",
          description:
            "Only Draft quotations with line items can be marked Completed.",
        });
        return;
      }
      notify("success", {
        message: "Status updated to Completed",
        description: "A purchase enquiry draft was created from this quote.",
      });
    } catch (err) {
      notify("error", {
        message: "Failed to mark as Completed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const getColumnFilterProps = (type, options = []) => ({
    filterIcon: (filtered) => (
      <FilterFilled style={{ color: filtered ? BRAND : "#bfbfbf" }} />
    ),
    filterDropdown: ({
      setSelectedKeys,
      selectedKeys,
      confirm,
      clearFilters,
    }) => (
      <Card
        size="small"
        bordered={false}
        style={{ boxShadow: "0 4px 12px rgba(0,0,0,0.15)", padding: 4 }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div style={{ marginBottom: 10 }}>
          {type === "date" ? (
            <RangePicker
              value={selectedKeys[0] || null}
              format={QUOTATION_DATE_FORMAT}
              onChange={(val) => setSelectedKeys(val ? [val] : [])}
              style={{ width: 260 }}
            />
          ) : (
            <Select
              allowClear
              placeholder="Select status"
              value={selectedKeys[0]}
              onChange={(val) => setSelectedKeys(val ? [val] : [])}
              style={{ width: 200 }}
              options={options}
            />
          )}
        </div>
        <Flex justify="space-between">
          <Button
            type="link"
            size="small"
            danger
            onClick={() => {
              clearFilters?.();
              confirm();
            }}
          >
            Reset
          </Button>
          <Button
            type="primary"
            size="small"
            style={{ background: BRAND, borderRadius: 4 }}
            onClick={() => confirm()}
          >
            Apply
          </Button>
        </Flex>
      </Card>
    ),
  });

  const handleTableChange = (page, limit, filters, _sorter, extra) => {
    // Mobile pagination calls onChange(page, limit) with no filters — keep
    // existing status/date filters instead of treating omission as clear.
    if (filters == null || typeof filters !== "object") {
      setPagination({ page, limit });
      return;
    }

    if (extra?.action === "paginate" || extra?.action === "sort") {
      setPagination({ page, limit });
      return;
    }

    if (Object.prototype.hasOwnProperty.call(filters, "status")) {
      setStatus(filters.status?.[0] || undefined);
    }
    if (Object.prototype.hasOwnProperty.call(filters, "issueDate")) {
      setDateRange(filters.issueDate?.[0] || null);
    }

    // Column filter Apply/Reset: always return to page 1.
    setPagination({ page: 1, limit });
    setSelectedRowKeys([]);
  };

  const rowActions = (row) => ({
    items: [
      {
        key: "view",
        label: "View",
        onClick: () => navigate(`${base}/${row.id}`),
      },
      ...(perms.canEdit && canEditQuotationRecord(row)
        ? [
            {
              key: "edit",
              label: "Edit",
              onClick: () => navigate(`${base}/${row.id}/edit`),
            },
          ]
        : []),
      ...(perms.canEdit &&
      row.status === "DRAFT" &&
      canEditQuotationRecord(row)
        ? [
            {
              key: "completed",
              label: "Mark as Completed",
              onClick: () => handleMarkCompleted(row.id),
            },
          ]
        : []),
      ...(perms.canCreate
        ? [
            {
              key: "dup",
              label: "Duplicate as draft",
              onClick: () => handleDuplicate(row.id),
            },
          ]
        : []),
      ...(canDelete
        ? [
            { type: "divider" },
            {
              key: "delete",
              label: "Delete",
              danger: true,
              onClick: () => confirmDelete(row.id, row.quoteNo),
            },
          ]
        : []),
    ],
  });

  const columns = [
    {
      title: "Quote No",
      dataIndex: "quoteNo",
      key: "quoteNo",
      width: 130,
      render: (v, row) => (
        <Button type="link" onClick={() => navigate(`${base}/${row.id}`)}>
          {v}
        </Button>
      ),
    },
    {
      title: "Customer",
      key: "customer",
      width: 230,
      render: (_, row) => (
        <Flex gap={6} align="center" style={{ whiteSpace: "nowrap" }}>
          <Text ellipsis style={{ maxWidth: 150 }}>
            {row.customer?.companyName || "—"}
          </Text>
          {row.customer?.customerId && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              ({row.customer.customerId})
            </Text>
          )}
        </Flex>
      ),
    },
    {
      title: "Subject",
      dataIndex: "notes",
      key: "subject",
      width: 200,
      render: (v) => {
        const subject = v?.trim();
        if (!subject) return <Text type="secondary">—</Text>;
        return (
          <Tooltip title={subject}>
            <Text ellipsis style={{ maxWidth: 180, cursor: "default" }}>
              {subject}
            </Text>
          </Tooltip>
        );
      },
    },
    {
      title: "Branch",
      key: "branch",
      width: 140,
      render: (_, row) => {
        const b = row.branch;
        if (!b) return <Text type="secondary">—</Text>;
        return (
          <Text style={{ fontSize: 13 }}>
            {b.code ? `${b.name} (${b.code})` : b.name}
          </Text>
        );
      },
    },
    {
      title: "Issue Date",
      dataIndex: "issueDate",
      key: "issueDate",
      width: 130,
      ...getColumnFilterProps("date"),
      filteredValue: dateRange?.length ? [dateRange] : null,
      render: (d) => (d ? formatQuotationDate(d) : "—"),
    },
    {
      title: "Expiry",
      dataIndex: "validUntil",
      key: "validUntil",
      width: 120,
      render: (d) => (d ? formatQuotationDate(d) : "—"),
    },
    {
      title: "Created By",
      dataIndex: "createdByActorName",
      key: "createdByActorName",
      width: 140,
      render: (v) => v || "—",
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 120,
      ...getColumnFilterProps("status", STATUS_OPTIONS),
      filteredValue: status ? [status] : null,
      render: (s) => <QuotationStatusBadge status={s} />,
    },
    ...(gstEnabled
      ? [
          {
            title: "Subtotal",
            dataIndex: "subtotal",
            key: "subtotal",
            align: "right",
            width: 120,
            render: formatInr,
          },
          {
            title: "GST",
            dataIndex: "taxTotal",
            key: "taxTotal",
            align: "right",
            width: 110,
            render: formatInr,
          },
          {
            title: "Grand Total",
            dataIndex: "grandTotal",
            key: "grandTotal",
            align: "right",
            width: 130,
            render: formatInr,
          },
        ]
      : [
          {
            title: "Total",
            dataIndex: "grandTotal",
            key: "grandTotal",
            align: "right",
            width: 130,
            render: formatInr,
          },
        ]),
    {
      title: "Updated",
      dataIndex: "updatedAt",
      key: "updatedAt",
      width: 120,
      render: (d) => (d ? formatQuotationDate(d) : "—"),
    },
    {
      title: "Actions",
      key: "action",
      width: 200,
      fixed: "right",
      render: (_, row) => (
        <Flex gap={4} align="center" onClick={(e) => e.stopPropagation()}>
          {perms.canExport && (
            <QuotationExportButtons
              quotationId={row.id}
              quoteNo={row.quoteNo}
              issueDate={row.issueDate}
              customerName={row.customer?.companyName}
              subject={row.notes}
              size="small"
            />
          )}
          <Dropdown menu={rowActions(row)} trigger={["click"]}>
            <Button
              type="text"
              icon={<MoreOutlined />}
              aria-label="More actions"
            />
          </Dropdown>
        </Flex>
      ),
    },
  ];

  return (
    <QuotationLayout
      title="Quotes"
      subtitle={
        selectedBranch
          ? `Quotes for ${selectedBranch.name}${selectedBranch.code ? ` (${selectedBranch.code})` : ""}`
          : "Search, filter, and manage quotes across branches"
      }
      extra={
        <PageActionBar>
          {perms.canCreate && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              style={{ background: BRAND }}
              onClick={() => navigate(`${base}/create`)}
            >
              New Quotation
            </Button>
          )}
        </PageActionBar>
      }
    >
      <FilterBar
        extra={
          <>
            {selectedRowKeys.length > 0 && (
              <Space>
                {perms.canEdit && (
                  <Popconfirm
                    title={`Mark ${selectedRowKeys.length} quotation(s) as Completed?`}
                    onConfirm={handleBulkComplete}
                  >
                    <Button>Mark Completed ({selectedRowKeys.length})</Button>
                  </Popconfirm>
                )}
                {canDelete && (
                  <Popconfirm
                    title="Delete selected?"
                    onConfirm={handleBulkDelete}
                  >
                    <Button danger>
                      Delete ({selectedRowKeys.length})
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            )}
            {hasFilters && (
              <Button
                type="link"
                danger
                icon={<ClearOutlined />}
                onClick={resetFilters}
              >
                Clear All
              </Button>
            )}
          </>
        }
      >
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search subject, customer, quote no, or product"
          aria-label="Search quotations by subject, customer, quote number, or product"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
          style={{ width: 380, maxWidth: "100%", borderRadius: 8 }}
        />
      </FilterBar>

      {membershipError ? (
        <QuotationEmptyState
          title="No branch assigned"
          description="No branch assigned. Contact an admin."
        />
      ) : !isFetching && rows.length === 0 ? (
        <QuotationEmptyState
          title={
            hasFilters ? "No matching quotations" : "No quotations yet"
          }
          description={
            hasFilters
              ? "Try adjusting search or column filters"
              : "Create your first quotation"
          }
          actionLabel={perms.canCreate ? "Create Quotation" : undefined}
          onAction={
            perms.canCreate ? () => navigate(`${base}/create`) : undefined
          }
        />
      ) : (
        <Card
          className="page-table-card"
          styles={{ body: { padding: 0 } }}
          style={{
            borderRadius: 12,
            overflow: "hidden",
            whiteSpace: "nowrap",
          }}
        >
          <DataTable
            rowKey="id"
            loading={isFetching || branchQueryParam === undefined}
            rowSelection={{
              selectedRowKeys,
              onChange: setSelectedRowKeys,
            }}
            columns={columns}
            dataSource={rows}
            scroll={{ x: "max-content" }}
            pagination={{
              current: pagination.page,
              pageSize: pagination.limit,
              total,
              showSizeChanger: true,
            }}
            onChange={handleTableChange}
            onRow={(record) => ({
              onClick: (event) => {
                const target = event?.target;
                if (
                  typeof target?.closest === "function" &&
                  target.closest(
                    ".ant-checkbox-wrapper, .ant-table-selection-column, .ant-dropdown-trigger, button, a",
                  )
                ) {
                  return;
                }
                navigate(`${base}/${record.id}`);
              },
              style: { cursor: "pointer" },
            })}
          />
        </Card>
      )}
    </QuotationLayout>
  );
}
