import { useMemo } from "react";
import { useSelector } from "react-redux";

/** Base path for quotation screens (admin vs technician portal). */
export default function useQuotationBasePath() {
  const role = useSelector((s) => s.auth?.user?.role);
  return useMemo(
    () =>
      role === "TECHNICIAN"
        ? "/technician/quotations"
        : "/super-admin/quotations",
    [role],
  );
}
