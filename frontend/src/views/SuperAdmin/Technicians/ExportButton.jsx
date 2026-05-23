import React from "react";
import ExportButton from "@components/ExportButton";
import { useExportData } from "@hooks/useExportData";

const TechniciansExportButton = ({ filters = {} }) => {
  const { exportData, loading, error } = useExportData(
    "/technicians",
    "Technicians",
  );

  const handleExport = async (format) => {
    await exportData(format, filters);
  };

  return (
    <ExportButton
      label="Export All"
      onExport={handleExport}
      loading={loading}
      error={error}
    />
  );
};

export default TechniciansExportButton;
