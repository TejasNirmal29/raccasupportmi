// src/views/SuperAdmin/PurchaseOrders/VendorSelect.jsx
import React, { useMemo, useState } from "react";
import { Select, Button, Flex, Typography } from "antd";
import { PlusOutlined, SearchOutlined, PhoneOutlined } from "@ant-design/icons";
import { useDebounce } from "use-debounce";
import { useLocation, useNavigate } from "react-router-dom";
import { useListVendorsQuery } from "@redux/api/purchaseOrderApi";
import SearchSelectEmpty from "@components/SearchSelectEmpty";
import { vendorBasePath } from "@helpers/portalPaths";

const { Text } = Typography;

function VendorOption({ vendor }) {
  if (!vendor) return null;
  return (
    <div style={{ padding: "4px 2px" }}>
      <Flex align="center" gap={8}>
        <Text strong ellipsis style={{ fontSize: 13, maxWidth: 240 }}>
          {vendor.name}
        </Text>
        {vendor.code ? (
          <Text style={{ fontSize: 11, color: "#9ca3af" }}>{vendor.code}</Text>
        ) : null}
      </Flex>
      {(vendor.contactName || vendor.phone || vendor.city) && (
        <Flex gap={10} wrap="wrap" style={{ marginTop: 2 }}>
          {vendor.contactName ? (
            <Text style={{ fontSize: 11, color: "#6b7280" }}>
              {vendor.contactName}
            </Text>
          ) : null}
          {vendor.phone ? (
            <Text style={{ fontSize: 11, color: "#6b7280" }}>
              <PhoneOutlined style={{ marginRight: 3 }} />
              {vendor.phone}
            </Text>
          ) : null}
          {vendor.city ? (
            <Text style={{ fontSize: 11, color: "#6b7280" }}>{vendor.city}</Text>
          ) : null}
        </Flex>
      )}
    </div>
  );
}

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
  const vendorBase = vendorBasePath(location.pathname);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 250);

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
        vendor: v,
      })),
    [vendors],
  );

  const goCreateVendor = () => {
    onBeforeNavigate?.();
    const back = returnTo || `${location.pathname}${location.search || ""}`;
    navigate(`${vendorBase}/new?returnTo=${encodeURIComponent(back)}`);
  };

  return (
    <Flex gap={8} style={style} align="stretch">
      <Select
        showSearch
        allowClear
        filterOption={false}
        defaultActiveFirstOption
        autoClearSearchValue
        size="large"
        placeholder="Type vendor name, code, or phone…"
        suffixIcon={<SearchOutlined style={{ color: "#9ca3af" }} />}
        style={{ flex: 1, minWidth: 0 }}
        value={value}
        loading={isFetching}
        options={options}
        optionRender={(opt) => (
          <VendorOption vendor={opt.data?.vendor} />
        )}
        optionLabelProp="label"
        onSearch={setSearch}
        onChange={onChange}
        notFoundContent={
          <SearchSelectEmpty
            loading={isFetching}
            query={search}
            hint="Type a vendor name or code — list is company-wide"
            emptyLabel={`No vendors match “${search.trim()}”`}
            onCreate={goCreateVendor}
            createLabel={
              search.trim() ? `Add “${search.trim()}”` : "Add new vendor"
            }
          />
        }
        dropdownStyle={{ padding: "4px 0" }}
        listHeight={320}
        popupMatchSelectWidth
      />
      <Button
        size="large"
        icon={<PlusOutlined />}
        onClick={goCreateVendor}
        aria-label="Add new vendor"
      >
        New
      </Button>
    </Flex>
  );
}
