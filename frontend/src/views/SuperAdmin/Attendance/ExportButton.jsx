import ExportButton from "@components/ExportButton";
import { useExportData } from "@hooks/useExportData";

/**
 * Exports the current attendance filters (dates, status, technician, search, branch).
 * Date modal is off — Attendance page already has its own date range / presets.
 */
const AttendanceExportButton = ({ filters = {} }) => {
  const { exportData, loading, error } = useExportData(
    "/reports/attendance",
    "Attendance",
    (format) => `/reports/attendance/export/${format}`,
  );

  const handleExport = async (format) => {
    await exportData(format, filters);
  };

  return (
    <ExportButton
      label="Export"
      onExport={handleExport}
      loading={loading}
      error={error}
      showDateModal={false}
      formats={["excel", "csv"]}
      accentColor="#701a40"
    />
  );
};

export default AttendanceExportButton;
