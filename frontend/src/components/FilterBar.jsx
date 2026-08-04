import React from "react";
import { Card, Flex } from "antd";

/**
 * Standard filter/search row for list pages.
 * Put Search Input and filter Selects as children; optional clear action on the right.
 */
export default function FilterBar({ children, extra, style }) {
  return (
    <Card className="page-filter-card" style={style} bordered>
      <Flex
        justify="space-between"
        align="center"
        wrap="wrap"
        gap="var(--space-2)"
      >
        <Flex gap="var(--space-2)" wrap="wrap" align="center" style={{ flex: 1 }}>
          {children}
        </Flex>
        {extra ? <Flex gap="var(--space-2)" wrap="wrap">{extra}</Flex> : null}
      </Flex>
    </Card>
  );
}
