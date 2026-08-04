import React from "react";
import { Q } from "./tokens";

/** Scoped sans-serif wrapper for quotation module */
export default function QuotationModuleShell({ children, className = "" }) {
  return (
    <div
      className={`quotation-module ${className}`}
      style={{
        fontFamily: Q.fontFamily,
        lineHeight: 1.5,
        color: Q.text,
        minHeight: "100%",
      }}
    >
      {children}
      <style>{`
        .quotation-module button:focus-visible,
        .quotation-module a:focus-visible {
          outline: 2px solid ${Q.brand};
          outline-offset: 2px;
        }
      `}</style>
    </div>
  );
}