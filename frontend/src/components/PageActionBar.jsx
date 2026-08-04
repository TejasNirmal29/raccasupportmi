import React from "react";
import { Flex } from "antd";

/** Consistent PageShell `extra` action cluster (primary CTAs right-aligned). */
export default function PageActionBar({ children, style }) {
  return (
    <Flex
      gap="var(--space-2)"
      align="center"
      wrap="wrap"
      justify="flex-end"
      style={{ width: "100%", ...style }}
    >
      {children}
    </Flex>
  );
}
