import React from "react";
import { Flex } from "antd";
import Constant from "@constants";

const { LOGO_MAIN, LOGO_INVERSE } = Constant;

export default function Logo({
  size = "medium",
  isDark = false,
  variant = "full",
  onClick,
}) {
  const sizeConfig = {
    small: { height: "32px" },
    medium: { height: "40px" },
    large: { height: "52px" },
  };
  const config = sizeConfig[size] || sizeConfig.medium;
  const logoUrl = LOGO_MAIN;

  if (variant === "icon") {
    return (
      <Flex
        align="center"
        justify="center"
        style={{
          cursor: onClick ? "pointer" : "default",
          backgroundColor: isDark ? "#1a1a1a" : "#ffffff",
          borderRadius: "8px",
          padding: "8px 12px",
        }}
        onClick={onClick}
      >
        <img
          src={logoUrl}
          alt="Racca Logo"
          width="160"
          height="80"
          loading="eager"
          fetchPriority="high"
          decoding="async"
          style={{
            height: config.height,
            width: "auto",
            objectFit: "contain",
          }}
        />
      </Flex>
    );
  }

  // Variant 2: Full logo with text
  return (
    <Flex
      align="center"
      justify="start"
      gap={8}
      style={{
        cursor: onClick ? "pointer" : "default",
        borderRadius: "8px",
        padding: "2px 14px",
      }}
      onClick={onClick}
    >
      <img
        src={logoUrl}
        alt="Racca Logo"
        width="160"
        height="80"
        loading="eager"
        fetchPriority="high"
        decoding="async"
        style={{
          height: config.height,
          width: "auto",
          objectFit: "contain",
        }}
      />
    </Flex>
  );
}
