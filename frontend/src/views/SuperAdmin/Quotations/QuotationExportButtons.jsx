import React from "react";
import { Button, Space } from "antd";
import { FileExcelOutlined, FilePdfOutlined } from "@ant-design/icons";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { downloadFile } from "@utils/exportUtils";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import {
  useLazyExportQuotationExcelQuery,
  useLazyExportQuotationProductsExcelQuery,
  useLazyExportQuotationPdfQuery,
} from "@redux/api/quotationApi";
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
  const [exportExcel, { isFetching: excelLoading }] =
    useLazyExportQuotationExcelQuery();
  const [exportProductsExcel, { isFetching: productsExcelLoading }] =
    useLazyExportQuotationProductsExcelQuery();

  if (!canExport) return null;

  const handleExport = async (formatKey, ext) => {
    try {
      const run =
        formatKey === "pdf"
          ? exportPdf
          : formatKey === "products-excel"
            ? exportProductsExcel
            : exportExcel;
      const result = await run(quotationId);
      if (result.error) throw result.error;

      const blob = await validateExportBlob(result.data);
      let filename = buildQuotationExportFilename(
        customerName,
        issueDate ?? new Date(),
        ext,
      );
      if (formatKey === "products-excel") {
        filename = filename.replace(/\.xlsx$/i, "-products.xlsx");
      }

      downloadFile(blob, filename);
      logRecentDownload({
        quotationId,
        quoteNo,
        format: formatKey,
        filename,
      });
      notify("success", {
        message: "Download started",
        description: `${ext.toUpperCase()} saved for ${quoteNo ?? "quotation"}`,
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
        onClick={() => handleExport("pdf", "pdf")}
      >
        PDF
      </Button>
      <Button
        size={size}
        block={block}
        icon={<FileExcelOutlined />}
        loading={excelLoading}
        onClick={() => handleExport("excel", "xlsx")}
      >
        Excel
      </Button>
      <Button
        size={size}
        block={block}
        icon={<FileExcelOutlined />}
        loading={productsExcelLoading}
        onClick={() => handleExport("products-excel", "xlsx")}
      >
        Products Excel
      </Button>
    </Space>
  );
}
