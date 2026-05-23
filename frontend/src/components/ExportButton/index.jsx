import React, { useState } from "react";
import { Dropdown, message } from "antd";
import {
  DownloadOutlined,
  DownOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import ExportDateModal from "@components/ExportDateModal";

const FORMAT_COLORS = {
  excel: { icon: <FileExcelOutlined />, color: "#16a34a", label: "Excel (.xlsx)" },
  csv: { icon: <FileTextOutlined />, color: "#2563eb", label: "CSV (.csv)" },
  pdf: { icon: <FilePdfOutlined />, color: "#dc2626", label: "PDF (.pdf)" },
};

/**
 * ExportButton
 *
 * Props:
 *   onExport      – async (format, dateRange) => void
 *   label         – button label string
 *   loading       – boolean
 *   error         – string | null
 *   showDateModal – boolean
 *   showLocation  – boolean  (pass through to ExportDateModal)
 *   cities        – string[] (pass through to ExportDateModal)
 *   accentColor   – optional CSS color string for the button accent dot
 */
const ExportButton = ({
  onExport,
  label = "Export",
  loading = false,
  error = null,
  showDateModal = false,
  showLocation = false,
  cities = [],
  accentColor,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingFormat, setPendingFormat] = useState(null);

  const handleFormatSelect = (format) => {
    if (!onExport) return;
    if (showDateModal) {
      setPendingFormat(format);
      setModalOpen(true);
      return;
    }
    onExport(format, null);
  };

  const handleModalConfirm = (dateRange) => {
    setModalOpen(false);
    if (onExport && pendingFormat) {
      onExport(pendingFormat, dateRange);
    }
    setPendingFormat(null);
  };

  const handleModalCancel = () => {
    setModalOpen(false);
    setPendingFormat(null);
  };

  const items = Object.entries(FORMAT_COLORS).map(([key, meta]) => ({
    key,
    label: (
      <span
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "2px 0",
        }}
      >
        <span style={{ color: meta.color, fontSize: 15 }}>{meta.icon}</span>
        <span style={{ fontSize: 13 }}>{meta.label}</span>
      </span>
    ),
    onClick: () => handleFormatSelect(key),
  }));

  React.useEffect(() => {
    if (error) message.error(error);
  }, [error]);

  return (
    <>
      <Dropdown menu={{ items }} disabled={loading} trigger={["click"]}>
        <button
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            padding: "0 14px",
            height: 34,
            borderRadius: 8,
            background: "#fff",
            border: "0.5px solid #d4d4d4",
            fontSize: 13,
            fontWeight: 500,
            color: "#1a1a1a",
            cursor: loading ? "not-allowed" : "pointer",
            opacity: loading ? 0.6 : 1,
            whiteSpace: "nowrap",
          }}
          disabled={loading}
        >
          {accentColor && (
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: accentColor,
                flexShrink: 0,
              }}
            />
          )}
          <DownloadOutlined style={{ fontSize: 14 }} />
          {label}
          <DownOutlined
            style={{ fontSize: 10, color: "#888", marginLeft: 2 }}
          />
        </button>
      </Dropdown>

      <ExportDateModal
        open={modalOpen}
        format={pendingFormat}
        onConfirm={handleModalConfirm}
        onCancel={handleModalCancel}
        showLocation={showLocation}
        cities={cities}
      />
    </>
  );
};

export default ExportButton;