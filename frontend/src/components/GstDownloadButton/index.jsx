import React, { useState } from "react";
import { Button, Tooltip, Typography, Space } from "antd";
import {
  DownloadOutlined,
  EyeOutlined,
  FilePdfOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import Services from "@services/index";

const { Text } = Typography;
const PRIMARY_COLOR = "#701a40";

/**
 * @param {string} storedPath - The full path or URL from the database
 * @param {function} notify - Notification hook instance
 */
const GstDownloadButton = ({ key, storedPath, type, notify }) => {
  const [loading, setLoading] = useState(false);
  console.log(storedPath);

  // 1. Extract filename and determine file type
  const filename = storedPath?.replace(/\\/g, "/").split("/").pop() || null;
  const isPdf = filename?.toLowerCase().endsWith(".pdf");

  if (!filename) {
    return (
      <Text type="secondary" style={{ fontSize: 12 }}>
        —
      </Text>
    );
  }

  const handleAction = async (e) => {
    // Prevent the Table row click event from firing
    e.stopPropagation();

    setLoading(true);
    try {
      // Logic assumes your backend requires 'type' (customers) and 'filename'
      // Adjust the 'type' logic based on your specific folder structure
      const blob = await Services.downloadFile({
        type: type || "gst",
        filename,
      });

      const blobUrl = URL.createObjectURL(blob);

      if (isPdf) {
        // Force download for PDFs
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        // Open images in a new tab for quick viewing
        window.open(blobUrl, "_blank", "noopener,noreferrer");
      }

      // Cleanup memory
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (error) {
      notify("error", {
        message: "Document Access Failed",
        description: "Unable to retrieve the GST document at this time.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Tooltip title={isPdf ? "Download PDF" : "View Image"}>
      <Button
        key={key}
        size="small"
        type="light" // Or "default" based on your theme
        loading={loading}
        onClick={handleAction}
        style={{
          display: "flex",
          alignItems: "center",
          borderRadius: "6px",
          borderColor: `${PRIMARY_COLOR}30`,
          color: PRIMARY_COLOR,
          fontSize: "12px",
          padding: "0 8px",
        }}
        icon={isPdf ? <FilePdfOutlined /> : <PictureOutlined />}
      >
        {isPdf ? "PDF" : "IMG"}
      </Button>
    </Tooltip>
  );
};

export default GstDownloadButton;
