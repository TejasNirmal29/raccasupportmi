import React from "react";
import { Button, Tooltip } from "antd";
import { FilePdfOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { downloadFile } from "@utils/exportUtils";
import { useLazyExportDeliveryChallanPdfQuery } from "@redux/api/deliveryChallanApi";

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

function buildFilename(customerName, challanDate) {
  const safe = (customerName || "Customer")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const date = challanDate ? dayjs(challanDate).format("DD-MM-YYYY") : "";
  return `DC ${safe}${date ? ` ${date}` : ""}.pdf`;
}

export default function DeliveryChallanExportButtons({
  dcId,
  dcNo,
  customerName,
  challanDate,
  size = "middle",
  showLabel = true,
}) {
  const notify = useNotifier();
  const [exportPdf, { isFetching }] = useLazyExportDeliveryChallanPdfQuery();

  const handlePdf = async (e) => {
    e?.stopPropagation?.();
    try {
      const result = await exportPdf(dcId);
      if (result.error) throw result.error;
      const blob = await validateExportBlob(result.data);
      downloadFile(blob, buildFilename(customerName, challanDate));
      notify("success", {
        message: "Download started",
        description: `PDF saved for ${dcNo ?? "delivery challan"}`,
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
      disabled={!dcId}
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
