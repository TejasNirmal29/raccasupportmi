import React, { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Modal,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
} from "antd";
import {
  DownloadOutlined,
  InboxOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import https from "@services/https";
import { downloadFile } from "@utils/exportUtils";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text, Paragraph } = Typography;
const { Dragger } = Upload;

const MAX_BYTES = 5 * 1024 * 1024;

function isAllowedFile(file) {
  const name = (file?.name || "").toLowerCase();
  return name.endsWith(".xlsx") || name.endsWith(".csv");
}

/**
 * Simple bulk import: download template + upload filled file (no wizard steps).
 */
export default function BulkImportModal({
  open,
  onClose,
  title,
  templateUrl,
  uploadUrl,
  templateFilename,
  entityLabel = "records",
  requiredFields = [],
  optionalFields = [],
  tips = [],
  accent = "#701a40",
  onSuccess,
}) {
  const notify = useNotifier();
  const [fileList, setFileList] = useState([]);
  const [downloading, setDownloading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const reset = () => {
    setFileList([]);
    setResult(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const selectedFile = fileList[0]?.originFileObj;

  const handleDownloadTemplate = async () => {
    try {
      setDownloading(true);
      const response = await https.get(templateUrl, {
        responseType: "blob",
        headers: {
          Accept:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      });
      const blob =
        response instanceof Blob
          ? response
          : response?.data instanceof Blob
            ? response.data
            : new Blob([response?.data ?? response]);
      if (!blob.size) throw new Error("Empty template file");
      downloadFile(blob, templateFilename);
      notify("success", { message: "Template downloaded" });
    } catch (err) {
      notify("error", {
        message: "Template download failed",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      notify("error", { message: "Choose a filled .xlsx or .csv file first" });
      return;
    }
    if (!isAllowedFile(selectedFile)) {
      notify("error", {
        message: "Invalid file type",
        description: "Only .xlsx or .csv files are accepted.",
      });
      return;
    }
    if (selectedFile.size > MAX_BYTES) {
      notify("error", {
        message: "File too large",
        description: "Maximum upload size is 5 MB.",
      });
      return;
    }

    try {
      setUploading(true);
      setResult(null);
      const formData = new FormData();
      formData.append("file", selectedFile);
      const payload = await https.post(uploadUrl, formData);
      const data = payload?.data ?? payload;
      const created = data?.totalCreated ?? 0;
      const updated = data?.totalUpdated ?? 0;
      const failed = data?.totalFailed ?? 0;
      const saved = created + updated;

      setResult(data);

      if (!saved) {
        notify("error", {
          message: "Nothing imported",
          description:
            payload?.message ||
            "No rows were created. Fix the errors below and try again.",
        });
        return;
      }

      notify("success", {
        message: failed > 0 ? "Partial import" : "Import complete",
        description: `${created} ${entityLabel} created${
          updated ? `, ${updated} updated` : ""
        }${failed ? `, ${failed} failed` : ""}.`,
      });
      onSuccess?.();
      setFileList([]);
    } catch (err) {
      notify("error", {
        message: "Upload failed",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setUploading(false);
    }
  };

  const errorColumns = useMemo(
    () => [
      {
        title: "Excel row",
        dataIndex: "index",
        width: 90,
        render: (_, row) =>
          row.excelRow != null
            ? row.excelRow
            : row.index == null
              ? "—"
              : row.index + 2,
      },
      {
        title: "Name",
        key: "label",
        width: 160,
        ellipsis: true,
        render: (_, row) => row.company || row.name || row.techId || "—",
      },
      {
        title: "Errors",
        dataIndex: "errors",
        render: (errors) => (errors || []).join("; "),
      },
    ],
    [],
  );

  return (
    <Modal
      open={open}
      title={title}
      onCancel={handleClose}
      width={560}
      destroyOnClose
      footer={[
        <Button key="close" onClick={handleClose}>
          Close
        </Button>,
        <Button
          key="upload"
          type="primary"
          icon={<UploadOutlined />}
          loading={uploading}
          disabled={!selectedFile}
          style={{ background: accent, borderColor: accent }}
          onClick={handleUpload}
        >
          Upload & import
        </Button>,
      ]}
    >
      <Space direction="vertical" size={14} style={{ width: "100%" }}>
        <div>
          <Button
            icon={<DownloadOutlined />}
            loading={downloading}
            onClick={handleDownloadTemplate}
            style={{ marginBottom: 8 }}
          >
            Download Excel template
          </Button>
          <Paragraph type="secondary" style={{ marginBottom: 8 }}>
            Fill tab <Text strong>1</Text> only, then upload the same file here.
          </Paragraph>
          {requiredFields.length > 0 && (
            <div style={{ marginBottom: 6 }}>
              <Text type="secondary">Required: </Text>
              {requiredFields.map((f) => (
                <Tag key={f} color="orange" style={{ marginBottom: 4 }}>
                  {f}
                </Tag>
              ))}
            </div>
          )}
          {optionalFields.length > 0 && (
            <div>
              <Text type="secondary">Optional: </Text>
              {optionalFields.map((f) => (
                <Tag key={f} style={{ marginBottom: 4 }}>
                  {f}
                </Tag>
              ))}
            </div>
          )}
        </div>

        {tips.length > 0 && (
          <Alert
            type="info"
            showIcon
            message="Quick tips"
            description={
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                {tips.slice(0, 4).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            }
          />
        )}

        <Dragger
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          maxCount={1}
          fileList={fileList}
          beforeUpload={(file) => {
            if (!isAllowedFile(file)) {
              notify("error", {
                message: "Invalid file",
                description: "Only .xlsx or .csv is allowed.",
              });
              return Upload.LIST_IGNORE;
            }
            if (file.size > MAX_BYTES) {
              notify("error", {
                message: "File too large",
                description: "Maximum size is 5 MB.",
              });
              return Upload.LIST_IGNORE;
            }
            return false;
          }}
          onChange={({ fileList: next }) => {
            setFileList(next.slice(-1));
            setResult(null);
          }}
          onRemove={() => setFileList([])}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined style={{ color: accent }} />
          </p>
          <p className="ant-upload-text">Drop filled .xlsx / .csv here</p>
          <p className="ant-upload-hint">Max 500 rows · 5 MB</p>
        </Dragger>

        {result && (
          <Alert
            type={
              !((result.totalCreated ?? 0) + (result.totalUpdated ?? 0))
                ? "error"
                : result.totalFailed
                  ? "warning"
                  : "success"
            }
            showIcon
            message={`${result.totalCreated ?? 0} created${
              result.totalUpdated != null
                ? ` · ${result.totalUpdated} updated`
                : ""
            } · ${result.totalFailed ?? 0} failed · ${
              result.totalSubmitted ?? 0
            } submitted`}
            description={
              (result.failed || []).length ? (
                <Table
                  size="small"
                  style={{ marginTop: 8 }}
                  rowKey={(r) =>
                    `${r.index}-${r.company || r.name || r.techId || ""}`
                  }
                  columns={errorColumns}
                  dataSource={(result.failed || []).slice(0, 30)}
                  pagination={false}
                  scroll={{ y: 160 }}
                />
              ) : null
            }
          />
        )}
      </Space>
    </Modal>
  );
}
