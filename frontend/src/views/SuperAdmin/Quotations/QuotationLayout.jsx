import React from "react";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { QuotationModuleShell } from "./design";
import useQuotationBasePath from "@hooks/useQuotationBasePath";

export default function QuotationLayout({
  title,
  subtitle,
  backPath,
  extra,
  children,
  hero,
}) {
  const quotationBase = useQuotationBasePath();
  return (
    <AppLayout>
      <QuotationModuleShell>
        <PageShell
          title={title}
          subtitle={subtitle}
          backPath={backPath ?? quotationBase}
          extra={extra}
        >
          {hero}
          {children}
        </PageShell>
      </QuotationModuleShell>
    </AppLayout>
  );
}
