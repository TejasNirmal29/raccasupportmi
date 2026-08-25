import React from "react";
import { Flex, Spin, Typography, Button } from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";

const { Text } = Typography;

export default function SearchSelectEmpty({
  loading,
  query,
  minChars = 0,
  hint,
  emptyLabel,
  onCreate,
  createLabel,
}) {
  const q = (query || "").trim();

  if (loading) {
    return (
      <Flex justify="center" align="center" style={{ padding: 20 }} gap={8}>
        <Spin size="small" />
        <Text type="secondary" style={{ fontSize: 13 }}>
          Searching…
        </Text>
      </Flex>
    );
  }

  const needsMore = minChars > 0 && q.length < minChars;

  return (
    <div style={{ padding: "14px 16px" }}>
      <Flex align="flex-start" gap={8}>
        <SearchOutlined style={{ color: "#9ca3af", marginTop: 3 }} />
        <div>
          <Text style={{ fontSize: 13, color: "#6b7280", display: "block" }}>
            {needsMore
              ? `Type at least ${minChars} characters to search`
              : q
                ? emptyLabel || `No matches for “${q}”`
                : hint || "Start typing to search"}
          </Text>
          {onCreate ? (
            <Button
              type={q && !needsMore ? "primary" : "link"}
              size="small"
              icon={<PlusOutlined />}
              style={{
                marginTop: 10,
                paddingInline: q && !needsMore ? undefined : 0,
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onCreate}
            >
              {createLabel ||
                (q && !needsMore ? `Add “${q}”` : "Add new")}
            </Button>
          ) : null}
        </div>
      </Flex>
    </div>
  );
}
