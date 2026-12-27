import React, { useState } from "react";
import { Button, Checkbox, Dropdown, Modal, Space, Typography } from "antd";
import { FileExcelOutlined, FilePdfOutlined } from "@ant-design/icons";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { downloadFile } from "@utils/exportUtils";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import {
  useLazyExportQuotationExcelQuery,
  useLazyExportQuotationPdfQuery,
} from "@redux/api/quotationApi";
import {
  buildQuotationExportFilename,
  buildQuotationSubjectPdfFilename,
  validateExportBlob,
} from "./quotationUtils";
import { logRecentDownload } from "./design";

const EXCEL_LINE_ITEM_COLUMNS = [
  ["sl", "Sr. No."],
  ["description", "Description"],
  ["hsn", "SKU / HSN"],
  ["qty", "Quantity"],
  ["per", "UOM"],
  ["rate", "Rate"],
  ["disc", "Discount %"],
  ["gst", "GST %"],
  ["amount", "Amount"],
  ["purchaseColumns", "Purchase Price (PP) & Total Amount"],
  ["internalNote", "Internal notes"],
];

const DEFAULT_EXCEL_LINE_ITEM_COLUMNS = EXCEL_LINE_ITEM_COLUMNS
  .map(([key]) => key)
  .filter((key) => !["purchaseColumns", "internalNote"].includes(key));

export function useQuotationExport({
  quotationId,
  quoteNo,
  issueDate,
  customerName,
  subject,
}) {
  const notify = useNotifier();
  const { canExport } = useQuotationPermissions();
  const [excelColumns, setExcelColumns] = useState(
    DEFAULT_EXCEL_LINE_ITEM_COLUMNS,
  );
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [exportPdf, { isFetching: pdfLoading }] = useLazyExportQuotationPdfQuery();
  const [exportExcel, { isFetching: excelLoading }] =
    useLazyExportQuotationExcelQuery();

  const handleExport = async (formatKey, ext, documentType) => {
    try {
      const run =
        formatKey === "pdf"
          ? exportPdf
          : exportExcel;
      const result = await run(
        formatKey === "excel"
          ? { id: quotationId, columns: excelColumns }
          : { id: quotationId, documentType },
      );
      if (result.error) throw result.error;

      const blob = await validateExportBlob(result.data);
      let filename = buildQuotationExportFilename(
        customerName,
        issueDate ?? new Date(),
        ext,
      );
      if (formatKey === "pdf") {
        const fallbackFilename = filename.replace(
          /\.pdf$/i,
          ` - ${documentType === "QUOTATION" ? "Quotation" : "Proforma Invoice"}.pdf`,
        );
        filename = buildQuotationSubjectPdfFilename(
          subject,
          fallbackFilename,
          documentType,
        );
      }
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
        description: `${documentType === "QUOTATION" ? "Quotation" : "Proforma Invoice"} ${ext.toUpperCase()} saved for ${quoteNo ?? "quotation"}`,
      });
    } catch (err) {
      notify("error", {
        message: "Export failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const excelModal = (
    <Modal
      title="Download quotation Excel"
      open={excelModalOpen}
      onCancel={() => setExcelModalOpen(false)}
      okText="Download Excel"
      confirmLoading={excelLoading}
      okButtonProps={{ disabled: excelColumns.length === 0 }}
      onOk={async () => {
        await handleExport("excel", "xlsx");
        setExcelModalOpen(false);
      }}
    >
      <Typography.Paragraph type="secondary">
        Select the optional columns to include in this workbook. Sensitive
        columns are disabled by default.
      </Typography.Paragraph>
      <Space direction="vertical">
        {EXCEL_LINE_ITEM_COLUMNS.map(([key, label]) => (
          <Checkbox
            key={key}
            checked={excelColumns.includes(key)}
            onChange={(event) =>
              setExcelColumns((current) =>
                event.target.checked
                  ? [...current, key]
                  : current.filter((selectedKey) => selectedKey !== key),
              )
            }
          >
            {label}
          </Checkbox>
        ))}
      </Space>
    </Modal>
  );

  return {
    canExport,
    pdfLoading,
    excelLoading,
    handleExport,
    openExcelModal: () => setExcelModalOpen(true),
    excelModal,
  };
}

export default function QuotationExportButtons({
  quotationId,
  quoteNo,
  issueDate,
  customerName,
  subject,
  size = "middle",
  block = false,
}) {
  const {
    canExport,
    pdfLoading,
    excelLoading,
    handleExport,
    openExcelModal,
    excelModal,
  } = useQuotationExport({
    quotationId,
    quoteNo,
    issueDate,
    customerName,
    subject,
  });

  if (!canExport) return null;

  return (
    <Space
      direction={block ? "vertical" : "horizontal"}
      style={block ? { width: "100%" } : undefined}
    >
      <Dropdown
        menu={{
          items: [
            { key: "PROFORMA_INVOICE", label: "Proforma Invoice PDF" },
            { key: "QUOTATION", label: "Quotation PDF" },
          ],
          onClick: ({ key }) => handleExport("pdf", "pdf", key),
        }}
        trigger={["click"]}
      >
        <Button size={size} block={block} icon={<FilePdfOutlined />} loading={pdfLoading}>
          PDF formats
        </Button>
      </Dropdown>
      <Button
        size={size}
        block={block}
        icon={<FileExcelOutlined />}
        loading={excelLoading}
        onClick={openExcelModal}
      >
        Excel
      </Button>
      {excelModal}
    </Space>
  );
}
