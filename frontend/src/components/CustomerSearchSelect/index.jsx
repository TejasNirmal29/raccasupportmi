// src/components/CustomerSearchSelect.jsx
//
// A smart customer search select that:
//   - Debounces before querying
//   - Shows rich option cards: company, POC, phone, city, category
//   - Highlights what matched (phone / email / GST / name)
//   - Min 2 chars before querying
//   - Optional "New" / empty-state CTA to quick-create a customer

import React, { useState, useMemo, useEffect } from "react";
import { Select, Tag, Typography, Flex, Avatar, Button } from "antd";
import {
  SearchOutlined,
  PhoneOutlined,
  EnvironmentOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import {
  useSearchCustomersQuery,
  useLazyGetCustomerQuery,
} from "@redux/api/customerApi";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
import QuickCreateCustomerModal from "@components/QuickCreateCustomerModal";
import SearchSelectEmpty from "@components/SearchSelectEmpty";

const { Text } = Typography;

const SELECT_UX = {
  showSearch: true,
  allowClear: true,
  filterOption: false,
  defaultActiveFirstOption: true,
  autoClearSearchValue: true,
  optionFilterProp: "label",
};

function guessMatchBadge(customer, q) {
  if (!q || q.length < 2) return null;
  const ql = q.toLowerCase();
  if (customerContactPhone(customer).includes(q))
    return { label: "Phone", color: "blue" };
  if (customer.pocEmail?.toLowerCase().includes(ql))
    return { label: "Email", color: "purple" };
  if (customer.gstNumber?.toLowerCase().includes(ql))
    return { label: "GST", color: "gold" };
  if (customer.customerId?.toLowerCase().includes(ql))
    return { label: "ID", color: "cyan" };
  if (customer.pocName?.toLowerCase().includes(ql))
    return { label: "POC", color: "geekblue" };
  if (customer.city?.toLowerCase().includes(ql))
    return { label: "City", color: "green" };
  if (customer.companyName?.toLowerCase().includes(ql))
    return { label: "Company", color: "default" };
  return null;
}

function CustomerOption({ customer, query }) {
  if (!customer) return null;
  const badge = guessMatchBadge(customer, query);

  return (
    <div style={{ padding: "4px 2px" }}>
      <Flex align="center" gap={10}>
        <Avatar
          size={32}
          style={{
            background: "#701a4015",
            color: "#701a40",
            fontWeight: 700,
            fontSize: 13,
            flexShrink: 0,
          }}
        >
          {customer.companyName?.[0]?.toUpperCase() ?? "?"}
        </Avatar>

        <div style={{ flex: 1, minWidth: 0 }}>
          <Flex align="center" gap={6} style={{ marginBottom: 2 }}>
            <Text
              strong
              ellipsis
              style={{ fontSize: 13, color: "#111827", maxWidth: 220 }}
            >
              {customer.companyName}
            </Text>
            {customer.customerId ? (
              <Text style={{ fontSize: 11, color: "#9ca3af", flexShrink: 0 }}>
                {customer.customerId}
              </Text>
            ) : null}
            {badge && (
              <Tag
                color={badge.color}
                style={{
                  fontSize: 10,
                  padding: "0 5px",
                  lineHeight: "16px",
                  margin: 0,
                  flexShrink: 0,
                }}
              >
                {badge.label}
              </Tag>
            )}
          </Flex>

          <Flex gap={10} wrap="wrap">
            {customer.pocName && (
              <Text style={{ fontSize: 11, color: "#6b7280" }}>
                {customer.pocName}
              </Text>
            )}
            {customerContactPhone(customer) && (
              <Text style={{ fontSize: 11, color: "#6b7280" }}>
                <PhoneOutlined style={{ marginRight: 3 }} />
                {customerContactPhone(customer)}
              </Text>
            )}
            {(customer.address || customer.city) && (
              <Text
                ellipsis
                style={{ fontSize: 11, color: "#6b7280", maxWidth: 260 }}
              >
                <EnvironmentOutlined style={{ marginRight: 3 }} />
                {[customer.address, customer.city].filter(Boolean).join(", ")}
              </Text>
            )}
          </Flex>
        </div>
      </Flex>
    </div>
  );
}

export default function CustomerSearchSelect({
  value,
  onChange,
  onSelect,
  initialCustomer = null,
  placeholder = "Search all branches by company, phone, email, GST, or customer ID…",
  size = "large",
  disabled = false,
  style,
  allowCreate = false,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedQ] = useDebounce(searchTerm, 250);
  const [selectedCustomer, setSelectedCustomer] = useState(initialCustomer);
  const [createOpen, setCreateOpen] = useState(false);
  const [fetchCustomer] = useLazyGetCustomerQuery();

  const shouldQuery = debouncedQ.trim().length >= 2;

  const { data: searchRes, isFetching } = useSearchCustomersQuery(
    {
      q: debouncedQ.trim(),
      limit: 15,
    },
    { skip: !shouldQuery },
  );

  const customers = useMemo(() => {
    const data = searchRes?.data;
    return Array.isArray(data) ? data : [];
  }, [searchRes?.data]);

  useEffect(() => {
    if (initialCustomer?.id) {
      setSelectedCustomer(initialCustomer);
    }
  }, [initialCustomer?.id]);

  const customerLabel = (c) => {
    if (!c) return undefined;
    const code = c.customerId?.trim();
    const name = c.companyName?.trim();
    if (name && code) return `${name} (${code})`;
    return name || code || c.id;
  };

  const options = useMemo(() => {
    const byId = new Map();
    if (selectedCustomer?.id) {
      byId.set(selectedCustomer.id, {
        value: selectedCustomer.id,
        label: customerLabel(selectedCustomer),
        customer: selectedCustomer,
      });
    }
    for (const c of customers) {
      byId.set(c.id, {
        value: c.id,
        label: customerLabel(c),
        customer: c,
      });
    }
    return Array.from(byId.values());
  }, [customers, selectedCustomer]);

  const resolveCustomer = async (id, opt) => {
    const fallback =
      opt?.customer ??
      opt?.data?.customer ??
      customers.find((c) => c.id === id) ??
      selectedCustomer ??
      null;
    if (!id) return fallback;
    try {
      const res = await fetchCustomer(id).unwrap();
      return res?.data ?? res ?? fallback;
    } catch {
      return fallback;
    }
  };

  const handleChange = async (id, opt) => {
    if (!id) {
      setSearchTerm("");
      setSelectedCustomer(null);
      onChange?.(undefined);
      onSelect?.(undefined, null);
      return;
    }
    onChange?.(id);
    const next = await resolveCustomer(id, opt);
    setSelectedCustomer(next);
    onSelect?.(id, next);
  };

  const handleCreated = async (customer) => {
    setCreateOpen(false);
    if (!customer?.id) return;
    setSearchTerm("");
    setSelectedCustomer(customer);
    onChange?.(customer.id);
    const full = await resolveCustomer(customer.id, { customer });
    setSelectedCustomer(full);
    onSelect?.(customer.id, full);
  };

  const openCreate = () => setCreateOpen(true);

  return (
    <>
      <Flex gap={8} style={style} align="stretch">
        <Select
          {...SELECT_UX}
          value={value}
          size={size}
          disabled={disabled}
          style={{ flex: 1, minWidth: 0 }}
          suffixIcon={<SearchOutlined style={{ color: "#9ca3af" }} />}
          placeholder={placeholder}
          notFoundContent={
            <SearchSelectEmpty
              loading={isFetching}
              query={searchTerm}
              minChars={2}
              hint="Search active customers across every branch by company, phone, email, GST, or customer ID."
              emptyLabel={`No customers match “${searchTerm.trim()}”`}
              onCreate={allowCreate && !disabled ? openCreate : undefined}
              createLabel={
                searchTerm.trim().length >= 2
                  ? `Add “${searchTerm.trim()}”`
                  : "Add new customer"
              }
            />
          }
          options={options}
          optionRender={(opt) => (
            <CustomerOption customer={opt.data?.customer} query={searchTerm} />
          )}
          optionLabelProp="label"
          onSearch={setSearchTerm}
          onChange={handleChange}
          loading={isFetching}
          dropdownStyle={{ padding: "4px 0" }}
          listHeight={360}
          popupMatchSelectWidth
        />
        {allowCreate && !disabled ? (
          <Button
            size={size}
            icon={<PlusOutlined />}
            onClick={openCreate}
            aria-label="Add new customer"
          >
            New
          </Button>
        ) : null}
      </Flex>

      {allowCreate ? (
        <QuickCreateCustomerModal
          open={createOpen}
          onCancel={() => setCreateOpen(false)}
          onCreated={handleCreated}
          initialCompanyName={
            searchTerm.trim().length >= 2 ? searchTerm.trim() : ""
          }
        />
      ) : null}
    </>
  );
}
