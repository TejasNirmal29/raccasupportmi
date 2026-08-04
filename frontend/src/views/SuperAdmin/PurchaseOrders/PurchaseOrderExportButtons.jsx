import React from "react";
import { Button, Tooltip } from "antd";
import { FilePdfOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { downloadFile } from "@utils/exportUtils";
import { useLazyExportPurchaseOrderPdfQuery } from "@redux/api/purchaseOrderApi";

async function validateExportBlob(blob) {
  if (!blob || !(blob instanceof Blob)) {
    throw new Error("Export returned an invalid file");
  }
  if (blob.size === 0) {
    throw new Error("Export returned an empty file");
  }
  if (
    blob.type?.includes("application/json") ||
    blob.type?.includes("text/plain")
  ) {
    const text = await blob.text();
    let message = "Export failed";
    try {
      const parsed = JSON.parse(text);
      message =
        parsed?.message ||
        parsed?.messages?.[0] ||
        parsed?.error ||
        message;
    } catch {
      if (text) message = text.slice(0, 200);
    }
    throw new Error(message);
  }
  return blob;
}

function buildPoPdfFilename(vendorName, issueDate) {
  const safe = (vendorName || "Vendor")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const date = issueDate ? dayjs(issueDate).format("DD-MM-YYYY") : "";
  return `PO ${safe}${date ? ` ${date}` : ""}.pdf`;
}

export default function PurchaseOrderExportButtons({
  poId,
  poNo,
  vendorName,
  issueDate,
  size = "middle",
  showLabel = true,
}) {
  const notify = useNotifier();
  const [exportPdf, { isFetching }] = useLazyExportPurchaseOrderPdfQuery();

  const handlePdf = async (e) => {
    e?.stopPropagation?.();
    try {
      const result = await exportPdf(poId);
      if (result.error) throw result.error;
      const blob = await validateExportBlob(result.data);
      const filename = buildPoPdfFilename(vendorName, issueDate);
      downloadFile(blob, filename);
      notify("success", {
        message: "Download started",
        description: `PDF saved for ${poNo ?? "purchase order"}`,
      });
    } catch (err) {
      notify("error", {
        message: "Export failed",
        description: Helpers.errorHandler(err) || err?.message || "Unknown error",
      });
    }
  };

  const button = (
    <Button
      size={size}
      icon={<FilePdfOutlined />}
      loading={isFetching}
      onClick={handlePdf}
      disabled={!poId}
    >
      {showLabel ? "PDF" : null}
    </Button>
  );

  return showLabel ? (
    button
  ) : (
    <Tooltip title="Download PDF">{button}</Tooltip>
  );
}
