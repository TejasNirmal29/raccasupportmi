import React from "react";
import ExportButton from "@components/ExportButton";
import { useExportData } from "@hooks/useExportData";

const ExpenseExportButton = ({ filters = {} }) => {
  const { exportData, loading, error } = useExportData("/expenses", "Expenses");

  const handleExport = async (format, dateRange) => {
    const dateParams = dateRange
      ? dateRange.mode === "custom"
        ? {
            dateFrom: dateRange.startDate,
            dateTo: dateRange.endDate,
          }
        : { preset: dateRange.preset || "this_month" }
      : {};
    await exportData(format, { ...filters, ...dateParams });
  };

  return (
    <ExportButton
      label="Export Reports"
      onExport={handleExport}
      loading={loading}
      error={error}
      showDateModal={true}
    />
  );
};

export default ExpenseExportButton;
