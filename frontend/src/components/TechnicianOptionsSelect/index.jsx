import React, { useMemo, useRef, useState } from "react";
import { Select } from "antd";
import { useDebounce } from "use-debounce";
import { useGetTechnicianOptionsQuery } from "@redux/api/technicianApi";
import { useGetTicketAssigneeOptionsQuery } from "@redux/api/ticketApi";
import { toAssigneeValue } from "@helpers/ticketAssignees";

const OPTIONS_LIMIT = 500;

export function parseTechnicianOptionsPayload(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
}

function toTechOnlyOption(tech) {
  if (!tech?.id) return null;
  const name = tech.fullName || tech.name || "Technician";
  const label = tech.techId ? `${name} (${tech.techId})` : name;
  return { value: tech.id, label };
}

function toMixedOption(person) {
  if (!person?.id) return null;
  const type = person.type === "USER" ? "USER" : "TECHNICIAN";
  const name = person.fullName || person.name || (type === "USER" ? "Super Admin" : "Technician");
  const label =
    person.label ||
    (type === "USER"
      ? `${name} (Super Admin)`
      : person.techId
        ? `${name} (Technician · ${person.techId})`
        : `${name} (Technician)`);
  return { value: toAssigneeValue(type, person.id), label };
}

/**
 * Searchable multi-select of assignable people.
 * Default: active technicians for a branch (GET /technicians/options).
 * includeSuperAdmins: technicians + Super Admins (GET /tickets/assignee-options).
 */
export default function TechnicianOptionsSelect({
  branchId,
  extraOptions,
  excludeIds,
  includeSuperAdmins = false,
  placeholder = "Select one or more technicians",
  disabled,
  size = "large",
  ...selectProps
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 300);
  const q = debouncedSearch.trim();
  const stickyOptionsRef = useRef(new Map());
  const selectedValues = selectProps.value;
  const queryArgs = {
    limit: OPTIONS_LIMIT,
    branchId,
    ...(q.length >= 2 ? { q } : {}),
  };

  const techQuery = useGetTechnicianOptionsQuery(queryArgs, {
    skip: !branchId || includeSuperAdmins,
  });
  const mixedQuery = useGetTicketAssigneeOptionsQuery(queryArgs, {
    skip: !branchId || !includeSuperAdmins,
  });

  const isFetching = includeSuperAdmins
    ? mixedQuery.isFetching
    : techQuery.isFetching;
  const loaded = parseTechnicianOptionsPayload(
    includeSuperAdmins ? mixedQuery.data : techQuery.data,
  );

  const options = useMemo(() => {
    const byId = new Map();
    const toOption = includeSuperAdmins ? toMixedOption : toTechOnlyOption;
    for (const person of [...loaded, ...(extraOptions ?? [])]) {
      const opt = toOption(person);
      if (opt) byId.set(opt.value, opt);
    }
    for (const opt of byId.values()) {
      stickyOptionsRef.current.set(opt.value, opt);
    }
    const selectedIds = Array.isArray(selectedValues)
      ? selectedValues
      : selectedValues
        ? [selectedValues]
        : [];
    for (const id of selectedIds) {
      const sticky = stickyOptionsRef.current.get(id);
      if (id && sticky && !byId.has(id)) byId.set(id, sticky);
    }
    const excluded = new Set(excludeIds ?? []);
    return [...byId.values()].filter((opt) => !excluded.has(opt.value));
  }, [loaded, extraOptions, excludeIds, selectedValues, includeSuperAdmins]);

  const emptyHint = includeSuperAdmins
    ? q
      ? `No active technicians or Super Admins match “${q}”`
      : "No assignable technicians or Super Admins in this branch"
    : q
      ? `No active technicians match “${q}”`
      : "No assignable technicians in this branch";

  return (
    <Select
      {...selectProps}
      mode="multiple"
      size={size}
      showSearch
      allowClear
      disabled={disabled}
      loading={isFetching}
      placeholder={placeholder}
      options={options}
      optionFilterProp="label"
      filterOption={
        q.length >= 2
          ? false
          : (input, option) => {
              const hay = String(option?.label ?? "").toLowerCase();
              return hay.includes(input.trim().toLowerCase());
            }
      }
      onSearch={setSearch}
      notFoundContent={isFetching ? "Loading…" : emptyHint}
    />
  );
}
