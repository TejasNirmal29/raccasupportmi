// src/views/SuperAdmin/PurchaseOrders/VendorSelect.jsx
import React, { useMemo, useState } from "react";
import { Select, Button, Flex } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useLocation, useNavigate } from "react-router-dom";
import { useListVendorsQuery } from "@redux/api/purchaseOrderApi";

/**
 * Vendor picker for POs / quotation→PO.
 * "New" navigates to the Vendors create page (no modal).
 * Pass `onBeforeNavigate` to persist a draft before leaving.
 */
export default function VendorSelect({
  value,
  onChange,
  style,
  returnTo,
  onBeforeNavigate,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 350);

  const { data: response, isFetching } = useListVendorsQuery({
    search: debouncedSearch || undefined,
    limit: 25,
    isActive: true,
  });

  const vendors = response?.data?.data ?? [];
  const options = useMemo(
    () =>
      vendors.map((v) => ({
        value: v.id,
        label: v.code ? `${v.name} (${v.code})` : v.name,
      })),
    [vendors],
  );

  const goCreateVendor = () => {
    onBeforeNavigate?.();
    const back =
      returnTo || `${location.pathname}${location.search || ""}`;
    navigate(
      `/super-admin/vendors/new?returnTo=${encodeURIComponent(back)}`,
    );
  };

  return (
    <Flex gap={8} style={style}>
      <Select
        showSearch
        allowClear
        filterOption={false}
        placeholder="Search vendor by name or code"
        style={{ flex: 1 }}
        value={value}
        loading={isFetching}
        options={options}
        onSearch={setSearch}
        onChange={onChange}
        notFoundContent={
          debouncedSearch.length ? "No vendors found" : "Type to search vendors"
        }
      />
      <Button icon={<PlusOutlined />} onClick={goCreateVendor}>
        New
      </Button>
    </Flex>
  );
}
