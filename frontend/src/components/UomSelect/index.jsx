import React, { useEffect, useRef } from "react";
import { Flex, Input, Select, Typography } from "antd";
import { EditOutlined, SearchOutlined } from "@ant-design/icons";
import {
  UOM_OTHERS,
  UOM_SELECT_OPTIONS,
  isPresetUom,
  normalizeUom,
} from "@constants/uom";

const { Text } = Typography;

function UomOption({ label, hint }) {
  return (
    <Flex justify="space-between" align="center" gap={16} style={{ width: "100%" }}>
      <Text strong style={{ fontSize: 13, color: "#111827" }}>
        {label}
      </Text>
      <Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
        {hint}
      </Text>
    </Flex>
  );
}

/**
 * Form-compatible UOM picker: searchable presets + Others (custom text).
 */
export default function UomSelect({
  value,
  onChange,
  disabled,
  size,
  placeholder = "Select unit",
  allowClear = true,
  style,
}) {
  const customRef = useRef(null);
  const focusCustom = useRef(false);

  const trimmed = normalizeUom(value);
  const usingCustom = Boolean(trimmed) && !isPresetUom(trimmed);
  const showingCustom = usingCustom || trimmed === UOM_OTHERS;
  const selectValue = showingCustom ? UOM_OTHERS : trimmed || undefined;
  const customText = trimmed === UOM_OTHERS ? "" : usingCustom ? trimmed : "";

  useEffect(() => {
    if (showingCustom && focusCustom.current) {
      customRef.current?.focus();
      focusCustom.current = false;
    }
  }, [showingCustom]);

  return (
    <div style={{ width: "100%", ...style }}>
      <Select
        size={size}
        disabled={disabled}
        allowClear={allowClear}
        showSearch
        optionFilterProp="label"
        placeholder={
          <span style={{ color: "#9ca3af" }}>
            <SearchOutlined style={{ marginRight: 6 }} />
            {placeholder}
          </span>
        }
        value={selectValue}
        options={UOM_SELECT_OPTIONS}
        style={{ width: "100%" }}
        popupMatchSelectWidth={false}
        dropdownStyle={{ minWidth: 280 }}
        listHeight={280}
        filterOption={(input, option) => {
          if (!option?.value) return false;
          const q = input.trim().toLowerCase();
          if (!q) return true;
          return [option.value, option.label, option.hint]
            .filter(Boolean)
            .some((part) => String(part).toLowerCase().includes(q));
        }}
        optionRender={(option) => (
          <UomOption
            label={option.data?.label ?? option.label}
            hint={option.data?.hint}
          />
        )}
        onChange={(next) => {
          if (!next) {
            onChange?.(undefined);
            return;
          }
          if (next === UOM_OTHERS) {
            focusCustom.current = true;
            onChange?.(usingCustom ? trimmed : UOM_OTHERS);
            return;
          }
          onChange?.(normalizeUom(next));
        }}
      />
      {showingCustom && (
        <div style={{ marginTop: 8 }}>
          <Input
            ref={customRef}
            size={size}
            disabled={disabled}
            maxLength={20}
            value={customText}
            placeholder="e.g. Box, Set, Kg"
            prefix={<EditOutlined style={{ color: "#9ca3af" }} />}
            suffix={
              <Text type="secondary" style={{ fontSize: 11 }}>
                {customText.length}/20
              </Text>
            }
            onChange={(e) => {
              const next = e.target.value.trimStart() || UOM_OTHERS;
              const normalized = normalizeUom(next);
              if (next !== UOM_OTHERS && isPresetUom(normalized)) {
                onChange?.(normalized);
                return;
              }
              onChange?.(next);
            }}
            status={trimmed === UOM_OTHERS ? "warning" : undefined}
          />
          <Text
            type="secondary"
            style={{ display: "block", marginTop: 4, fontSize: 12, lineHeight: 1.4 }}
          >
            {trimmed === UOM_OTHERS
              ? "Type the unit that should appear on quotes and POs."
              : "Custom unit — shown on documents as entered."}
          </Text>
        </div>
      )}
    </div>
  );
}
