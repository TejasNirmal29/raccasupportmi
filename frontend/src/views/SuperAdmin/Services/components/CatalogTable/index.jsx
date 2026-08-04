// src/pages/super-admin/catalog/components/CatalogTable.jsx
import React, { useState, useMemo, useCallback } from "react";
import {
  Input, Button, Card, Space,
  Popconfirm, Tooltip,
} from "antd";
import { SearchOutlined, PlusOutlined, EditOutlined, DeleteOutlined } from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

/**
 * Props:
 *   data             — array of records (from parent's RTK query)
 *   meta             — pagination meta { total, page, limit, totalPages }
 *   isLoading        — boolean
 *   onSearch         — (search: string) => void
 *   onPageChange     — (page, limit) => void
 *   useDeleteMutation — RTK delete mutation hook  ← hook called HERE inside component, safe
 *   columns          — extra columns (actions appended automatically)
 *   onAdd            — () => void
 *   onEdit           — (record) => void
 *   addLabel         — default "Add"
 *   searchPlaceholder
 *   toolbarExtra     — optional ReactNode rendered between search and add button (e.g. a category dropdown)
 */
export default function CatalogTable({
  data,
  meta,
  isLoading,
  onSearch,
  onPageChange,
  useDeleteMutation,
  columns = [],
  onAdd,
  onEdit,
  addLabel = "Add",
  searchPlaceholder = "Search by name...",
  toolbarExtra = null,
}) {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canCreate = can(MODULE.SETTINGS, "create");

  const [search, setSearch] = useState("");
  const [debouncedSearch]   = useDebounce(search, 600);

  // ✅ Hook called at top level of this component — always safe
  const [deleteRecord, { isLoading: isDeleting }] = useDeleteMutation();

  // Notify parent when debounced search changes
  React.useEffect(() => {
    onSearch?.(debouncedSearch || undefined);
  }, [debouncedSearch, onSearch]);

  const handleDelete = useCallback(async (id) => {
    try {
      await deleteRecord(id).unwrap();
      notify("success", { message: "Deleted successfully" });
    } catch (err) {
      notify("error", {
        message: "Delete failed",
        description: Helpers.errorHandler(err),
      });
    }
  }, [deleteRecord, notify]);

  const actionColumn = useMemo(() => ({
    title:  "Actions",
    key:    "actions",
    align:  "right",
    width:  120,
    render: (_, row) => (
      <Space>
        <Tooltip title="Edit">
          <Button
            type="text"
            icon={<EditOutlined style={{ color: "var(--primary, #1677ff)" }} />}
            aria-label="Edit record"
            onClick={() => onEdit(row)}
          />
        </Tooltip>

        {row.isDefault || row.isOther ? (
          <Tooltip title="System records cannot be deleted">
            <Button
              type="text"
              disabled
              icon={<DeleteOutlined />}
              aria-label="System record cannot be deleted"
            />
          </Tooltip>
        ) : (
          <Popconfirm
            title="Delete this record?"
            description="This action cannot be undone."
            onConfirm={() => handleDelete(row.id)}
            okButtonProps={{ danger: true, loading: isDeleting }}
            okText="Delete"
          >
            <Tooltip title="Delete">
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label="Delete record"
              />
            </Tooltip>
          </Popconfirm>
        )}
      </Space>
    ),
  }), [onEdit, handleDelete, isDeleting]);

  const allColumns = useMemo(
    () => [...columns, actionColumn],
    [columns, actionColumn],
  );

  return (
    <>
      <FilterBar
        extra={
          canCreate ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={onAdd} style={{ borderRadius: 8 }}>
              {addLabel}
            </Button>
          ) : null
        }
      >
        <Input
          placeholder={searchPlaceholder}
          prefix={<SearchOutlined />}
          style={{ maxWidth: 320, height: 38 }}
          value={search}
          onChange={(e) => { setSearch(e.target.value); onPageChange?.(1, meta?.limit ?? 10); }}
          allowClear
          onClear={() => { setSearch(""); onSearch?.(undefined); }}
        />
        {toolbarExtra}
      </FilterBar>

      <Card className="page-table-card" styles={{ body: { padding: 0 } }}>
        <DataTable
          dataSource={data}
          columns={allColumns}
          meta={meta}
          loading={isLoading}
          onChange={onPageChange}
          rowKey="id"
        />
      </Card>
    </>
  );
}
