import React, { useEffect, useState } from "react";
import { Flex, Typography } from "antd";
import { CARD_STYLE, Q } from "./tokens";

const { Text } = Typography;

function useCountUp(target, duration = 600) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const num = Number(target) || 0;
    if (num === 0) {
      setValue(0);
      return;
    }
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      setValue(num * p);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export default function QuotationKpiCard({
  icon,
  label,
  value,
  sub,
  color = Q.brand,
  suffix = "",
  format = "number",
}) {
  const animated = useCountUp(typeof value === "number" ? value : parseFloat(value) || 0);
  const display =
    format === "currency"
      ? new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(animated)
      : format === "percent"
        ? `${animated.toFixed(1)}%`
        : Math.round(animated).toLocaleString("en-IN");

  return (
    <div style={{ ...CARD_STYLE, padding: "12px 16px", height: "100%", transition: Q.transition }}>
      <Flex gap={12} align="center">
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 10,
            flexShrink: 0,
            background: `${color}18`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            color,
          }}
        >
          {icon}
        </div>
        <div style={{ minWidth: 0 }}>
          <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
            {label}
          </Text>
          <Flex align="baseline" gap={3}>
            <Text strong style={{ fontSize: 20, lineHeight: 1.2, color }}>
              {display}
              {suffix}
            </Text>
          </Flex>
          {sub && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              {sub}
            </Text>
          )}
        </div>
      </Flex>
    </div>
  );
}
