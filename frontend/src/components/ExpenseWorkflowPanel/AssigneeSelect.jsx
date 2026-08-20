import React, { useEffect, useState } from "react";
import { Select } from "antd";
import { useLazySearchExpenseAssigneesQuery } from "@redux/api/expenseApi";
import { encodeAssigneeValue } from "@constants/expenseWorkflow";
import { getOptionsPayload } from "./shared";

export default function AssigneeSelect({
  value,
  onChange,
  placeholder,
  allowClear = false,
  usersOnly = false,
  style,
  getPopupContainer,
  size,
}) {
  const [searchAssignees, { isFetching }] = useLazySearchExpenseAssigneesQuery();
  const [options, setOptions] = useState([]);

  const load = (q) => {
    searchAssignees({ q: q || undefined, limit: 20 })
      .unwrap()
      .then((res) => {
        const rows = getOptionsPayload(res).filter((row) =>
          usersOnly ? row.type === "USER" : true,
        );
        setOptions(
          rows.map((row) => ({
            value: encodeAssigneeValue(row.type, row.id),
            label: row.label || row.name,
          })),
        );
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [usersOnly]);

  return (
    <Select
      showSearch
      allowClear={allowClear}
      filterOption={false}
      value={value}
      onChange={onChange}
      onSearch={load}
      loading={isFetching}
      options={options}
      placeholder={placeholder || "Search name or email…"}
      style={style}
      size={size}
      getPopupContainer={getPopupContainer}
    />
  );
}
