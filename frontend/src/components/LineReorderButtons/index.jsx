import React from "react";
import { Button, Space } from "antd";
import { ArrowDownOutlined, ArrowUpOutlined } from "@ant-design/icons";

/**
 * Quote-style line reorder (up / down). Always use htmlType="button"
 * so clicks inside a Form do not submit.
 */
export default function LineReorderButtons({
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
}) {
  if (!canMoveUp && !canMoveDown) return null;

  return (
    <Space size={0}>
      <Button
        type="text"
        htmlType="button"
        icon={<ArrowUpOutlined />}
        disabled={!canMoveUp}
        aria-label="Move line up"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onMoveUp?.();
        }}
      />
      <Button
        type="text"
        htmlType="button"
        icon={<ArrowDownOutlined />}
        disabled={!canMoveDown}
        aria-label="Move line down"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onMoveDown?.();
        }}
      />
    </Space>
  );
}
