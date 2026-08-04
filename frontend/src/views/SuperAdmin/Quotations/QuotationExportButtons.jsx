import React from "react";
import { Button, Space } from "antd";
import { FilePdfOutlined } from "@ant-design/icons";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { downloadFile } from "@utils/exportUtils";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import { useLazyExportQuotationPdfQuery } from "@redux/api/quotationApi";
import {
  buildQuotationExportFilename,
  validateExportBlob,
} from "./quotationUtils";
import { logRecentDownload } from "./design";

export default function QuotationExportButtons({
  quotationId,
  quoteNo,
  issueDate,
  customerName,
  size = "middle",
  block = false,
}) {
  const notify = useNotifier();
  const { canExport } = useQuotationPermissions();
  const [exportPdf, { isFetching: pdfLoading }] = useLazyExportQuotationPdfQuery();

  if (!canExport) return null;

  const handleExportPdf = async () => {
    try {
      const result = await exportPdf(quotationId);
      if (result.error) throw result.error;

      const blob = await validateExportBlob(result.data);
      const filename = buildQuotationExportFilename(
        customerName,
        issueDate ?? new Date(),
        "pdf",
      );

      downloadFile(blob, filename);
      logRecentDownload({
        quotationId,
        quoteNo,
        format: "pdf",
        filename,
      });
      notify("success", {
        message: "Download started",
        description: `PDF saved for ${quoteNo ?? "quotation"}`,
      });
    } catch (err) {
      notify("error", {
        message: "Export failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Space
      direction={block ? "vertical" : "horizontal"}
      style={block ? { width: "100%" } : undefined}
    >
      <Button
        size={size}
        block={block}
        icon={<FilePdfOutlined />}
        loading={pdfLoading}
        onClick={handleExportPdf}
      >
        PDF
      </Button>
    </Space>
  );
}
