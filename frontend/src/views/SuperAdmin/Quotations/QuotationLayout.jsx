import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { QuotationModuleShell } from "./design";

export default function QuotationLayout({
  title,
  subtitle,
  backPath,
  extra,
  children,
  hero,
  embedded = false,
}) {
  const role = useSelector((s) => s.auth?.user?.role);
  const homePath = useMemo(
    () => (role === "TECHNICIAN" ? "/technician/home" : "/super-admin/home"),
    [role],
  );

  if (embedded) {
    return (
      <>
        {extra ? (
          <div style={{ marginBottom: 12, display: "flex", justifyContent: "flex-end" }}>
            {extra}
          </div>
        ) : null}
        {hero}
        {children}
      </>
    );
  }

  return (
    <AppLayout>
      <QuotationModuleShell>
        <PageShell
          title={title}
          subtitle={subtitle}
          backPath={backPath ?? homePath}
          extra={extra}
        >
          {hero}
          {children}
        </PageShell>
      </QuotationModuleShell>
    </AppLayout>
  );
}
