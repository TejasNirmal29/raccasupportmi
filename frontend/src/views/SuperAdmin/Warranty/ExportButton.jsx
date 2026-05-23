import React from "react";
import ExportButton from "@components/ExportButton";
import { useExportData } from "@hooks/useExportData";
import { dateRangeToParams } from "@utils/exportUtils";

const WarrantyExportButton = ({ filters = {} }) => {
  const { exportData, loading, error } = useExportData(
    "/warranties",
    "Warranties",
  );

  const handleExport = async (format, dateRange) => {
    const dateParams = dateRange ? dateRangeToParams(dateRange) : {};
    await exportData(format, { ...filters, ...dateParams });
  };

  return (
    <ExportButton
      label="Export"
      onExport={handleExport}
      loading={loading}
      error={error}
      showDateModal={true}
    />
  );
};

export default WarrantyExportButton;
