// src/components/CustomerSearchSelect.jsx
//
// A smart customer search select that:
//   - Debounces 400ms before querying
//   - Shows rich option cards: company, POC, phone, city, category, product categories
//   - Highlights what matched (phone / email / GST / name) with a subtle badge
//   - Min 2 chars before querying (matches backend limit check)
//   - Works as a controlled or uncontrolled Form.Item child
//   - Calls onSelect(id, customerObject) so parent can use the full record
//   - Optional "New" / empty-state CTA to quick-create a customer

import React, { useState, useMemo, useEffect } from "react";
import { Select, Tag, Typography, Flex, Avatar, Spin, Button } from "antd";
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

const { Text } = Typography;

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
    <div style={{ padding: "6px 2px" }}>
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
              style={{ fontSize: 13, color: "#111827", maxWidth: 180 }}
            >
              {customer.companyName}
            </Text>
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
                👤 {customer.pocName}
              </Text>
            )}
            {customerContactPhone(customer) && (
              <Text style={{ fontSize: 11, color: "#6b7280" }}>
                <PhoneOutlined style={{ marginRight: 3 }} />
                {customerContactPhone(customer)}
              </Text>
            )}
            {customer.city && (
              <Text style={{ fontSize: 11, color: "#6b7280" }}>
                <EnvironmentOutlined style={{ marginRight: 3 }} />
                {customer.city}
              </Text>
            )}
            {customer.address && (
              <Text
                ellipsis
                style={{ fontSize: 11, color: "#6b7280", maxWidth: 220 }}
              >
                {customer.address}
              </Text>
            )}
          </Flex>
        </div>
      </Flex>

      {(customer.category || customer.productCategories?.length > 0) && (
        <Flex gap={4} wrap="wrap" style={{ marginTop: 6, marginLeft: 42 }}>
          {customer.category && (
            <Tag
              color="volcano"
              style={{
                fontSize: 10,
                padding: "0 6px",
                lineHeight: "16px",
                margin: 0,
              }}
            >
              {customer.category.name}
            </Tag>
          )}
          {customer.productCategories?.map((pc) => (
            <Tag
              key={pc.id}
              color="purple"
              style={{
                fontSize: 10,
                padding: "0 6px",
                lineHeight: "16px",
                margin: 0,
              }}
            >
              {pc.name}
            </Tag>
          ))}
        </Flex>
      )}
    </div>
  );
}

export default function CustomerSearchSelect({
  value,
  onChange,
  onSelect,
  initialCustomer = null,
  placeholder = "Search by company, POC, phone, email or GST…",
  size = "large",
  disabled = false,
  style,
  allowCreate = false,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedQ] = useDebounce(searchTerm, 400);
  const [selectedCustomer, setSelectedCustomer] = useState(initialCustomer);
  const [createOpen, setCreateOpen] = useState(false);
  const [fetchCustomer] = useLazyGetCustomerQuery();

  const shouldQuery = debouncedQ.length >= 2;

  const { data: searchRes, isFetching } = useSearchCustomersQuery(
    {
      q: debouncedQ,
      limit: 10,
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

  const emptyState = isFetching ? (
    <Flex justify="center" style={{ padding: 16 }}>
      <Spin size="small" />
    </Flex>
  ) : searchTerm.length < 2 ? (
    <div style={{ padding: "12px 16px", color: "#9ca3af", fontSize: 13 }}>
      Type at least 2 characters to search
      {allowCreate && !disabled ? (
        <div style={{ marginTop: 10 }}>
          <Button
            type="link"
            size="small"
            icon={<PlusOutlined />}
            style={{ paddingInline: 0 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setCreateOpen(true)}
          >
            Add new customer
          </Button>
        </div>
      ) : null}
    </div>
  ) : (
    <div style={{ padding: "12px 16px", color: "#9ca3af", fontSize: 13 }}>
      No customers found for &quot;{searchTerm}&quot;
      {allowCreate && !disabled ? (
        <div style={{ marginTop: 10 }}>
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setCreateOpen(true)}
          >
            Add &quot;{searchTerm.trim()}&quot;
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <Flex gap={8} style={style} align="flex-start">
        <Select
          showSearch
          allowClear
          filterOption={false}
          value={value}
          size={size}
          disabled={disabled}
          style={{ flex: 1, minWidth: 0 }}
          placeholder={
            <span style={{ color: "#9ca3af" }}>
              <SearchOutlined style={{ marginRight: 6 }} />
              {placeholder}
            </span>
          }
          notFoundContent={emptyState}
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
        />
        {allowCreate && !disabled ? (
          <Button
            size={size}
            icon={<PlusOutlined />}
            onClick={() => setCreateOpen(true)}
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
