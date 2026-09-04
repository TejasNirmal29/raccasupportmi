import React, { useEffect, useRef, useState } from "react";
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
  seedOptions = [],
}) {
  const [searchAssignees, { isFetching }] = useLazySearchExpenseAssigneesQuery();
  const [options, setOptions] = useState(seedOptions);
  const timerRef = useRef(null);

  const load = (q) => {
    searchAssignees({ q: q?.trim() || undefined, limit: 30 })
      .unwrap()
      .then((res) => {
        const rows = getOptionsPayload(res).filter((row) =>
          usersOnly ? row.type === "USER" : true,
        );
        const mapped = rows.map((row) => ({
          value: encodeAssigneeValue(row.type, row.id),
          label: row.label || row.name,
        }));
        setOptions((prev) => {
          const keep = prev.filter(
            (p) => p.value === value && !mapped.some((m) => m.value === p.value),
          );
          const seeds = (seedOptions || []).filter(
            (p) =>
              p.value === value &&
              !mapped.some((m) => m.value === p.value) &&
              !keep.some((k) => k.value === p.value),
          );
          return [...seeds, ...keep, ...mapped];
        });
      })
      .catch(() => {});
  };

  const onSearch = (q) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => load(q), 250);
  };

  useEffect(() => {
    load();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usersOnly]);

  useEffect(() => {
    if (!seedOptions?.length) return;
    setOptions((prev) => {
      const extra = seedOptions.filter(
        (s) => !prev.some((p) => p.value === s.value),
      );
      return extra.length ? [...extra, ...prev] : prev;
    });
  }, [seedOptions]);

  return (
    <Select
      showSearch
      allowClear={allowClear}
      filterOption={false}
      defaultActiveFirstOption={false}
      value={value}
      onChange={onChange}
      onSearch={onSearch}
      loading={isFetching}
      options={options}
      placeholder={placeholder || "Search name or email…"}
      notFoundContent={isFetching ? "Searching…" : "No matches"}
      style={style}
      size={size}
      getPopupContainer={getPopupContainer}
    />
  );
}
