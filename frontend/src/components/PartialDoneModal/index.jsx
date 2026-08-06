// src/components/PartialDoneModal.jsx
import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Form,
  Input,
  Typography,
  Divider,
  Upload,
  Flex,
  message,
  Tag,
  Button,
} from "antd";
import {
  SyncOutlined,
  InboxOutlined,
  FileImageOutlined,
} from "@ant-design/icons";
import { useUpdateTicketStatusMutation } from "@redux/api/ticketApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text } = Typography;
const BRAND = "#701a40";
const CYAN = "#0891b2";
const MAX_FILES = 5;

function isAllowedImage(file) {
  return ["image/jpeg", "image/png"].includes(file.type);
}

export default function PartialDoneModal({ ticket, onClose, role }) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState([]);
  const [previews, setPreviews] = useState({});
  // Native file dialog blurs the window; ghost clicks after focus must not close.
  // Only arm from Upload onClick (dialog open) — not from drag-drop onChange.
  const pickingFile = useRef(false);
  const releasePickTimer = useRef(null);

  const isTechnician = role === "TECHNICIAN";

  const [updateStatus, { isLoading }] = useUpdateTicketStatusMutation();

  useEffect(() => {
    const next = {};
    for (const f of fileList) {
      const raw = f.originFileObj;
      if (raw) next[f.uid] = URL.createObjectURL(raw);
    }
    setPreviews(next);
    return () => {
      Object.values(next).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [fileList]);

  const clearPickGuard = (delayMs = 0) => {
    if (releasePickTimer.current) window.clearTimeout(releasePickTimer.current);
    releasePickTimer.current = window.setTimeout(() => {
      pickingFile.current = false;
      releasePickTimer.current = null;
    }, delayMs);
  };

  useEffect(() => {
    const onWindowFocus = () => {
      if (!pickingFile.current) return;
      clearPickGuard(750);
    };
    window.addEventListener("focus", onWindowFocus);
    return () => {
      window.removeEventListener("focus", onWindowFocus);
      if (releasePickTimer.current) window.clearTimeout(releasePickTimer.current);
    };
  }, []);

  const armFilePick = () => {
    pickingFile.current = true;
    // If the window never blurs (or focus is missed), do not leave Cancel stuck.
    clearPickGuard(120_000);
  };

  const safeClose = () => {
    if (pickingFile.current) return;
    onClose();
  };

  const onFinish = async (values) => {
    if (isTechnician && fileList.length === 0) {
      notify("error", { message: "At least one progress photo is required." });
      return;
    }

    try {
      const formData = new FormData();
      formData.append("status", "PARTIAL_DONE");
      if (values.note) formData.append("note", values.note);
      fileList.forEach(
        (f) =>
          f.originFileObj && formData.append("proofPhotos", f.originFileObj),
      );

      await updateStatus({ id: ticket.id, body: formData }).unwrap();
      notify("success", {
        message: "Status updated to Partial Done",
        description: `${ticket.ticketNo} is now marked as Partial Done.`,
      });
      onClose();
    } catch (err) {
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const uploadProps = {
    multiple: true,
    accept: "image/jpeg,image/png",
    fileList,
    showUploadList: false,
    beforeUpload: (file) => {
      if (!isAllowedImage(file)) {
        notify("error", { message: "JPG/PNG only" });
        return Upload.LIST_IGNORE;
      }
      if (file.size > 10 * 1024 * 1024) {
        message.error("Each image must be <= 10 MB");
        return Upload.LIST_IGNORE;
      }
      return false;
    },
    onChange: ({ fileList: next }) => {
      const cleaned = next
        .filter((f) => f.status !== "error")
        .filter((f) => !f.originFileObj || isAllowedImage(f.originFileObj))
        .slice(0, MAX_FILES);
      if (next.length > MAX_FILES) {
        notify("warning", { message: `Max ${MAX_FILES} photos allowed` });
      }
      setFileList(cleaned);
    },
    onRemove: (file) => setFileList((p) => p.filter((f) => f.uid !== file.uid)),
  };

  const handleOk = () => {
    if (isTechnician && fileList.length === 0) {
      notify("error", { message: "At least one progress photo is required." });
      return;
    }
    form.submit();
  };

  return (
    <Modal
      open
      centered
      width={480}
      closable={false}
      maskClosable={false}
      keyboard={false}
      destroyOnClose={false}
      getContainer={() => document.body}
      onCancel={() => {}}
      footer={[
        <Button
          key="cancel"
          style={{ height: 38, borderRadius: 8 }}
          onClick={safeClose}
        >
          Cancel
        </Button>,
        <Button
          key="ok"
          type="primary"
          loading={isLoading}
          icon={<SyncOutlined />}
          style={{
            background: CYAN,
            borderColor: CYAN,
            height: 38,
            borderRadius: 8,
            fontWeight: 600,
          }}
          onClick={handleOk}
        >
          Mark Partial Done
        </Button>,
      ]}
      title={
        <Flex align="center" gap={12} style={{ padding: "4px 0" }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "#ecfeff",
              border: "1.5px solid #a5f3fc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <SyncOutlined style={{ color: CYAN, fontSize: 18 }} />
          </div>
          <Flex vertical gap={1}>
            <Flex align="center" gap={8}>
              <Text strong style={{ fontSize: 15 }}>
                Mark Partial Done
              </Text>
              {ticket?.status === "PARTIAL_DONE" && (
                <Tag
                  color="cyan"
                  style={{
                    fontSize: 10,
                    borderRadius: 10,
                    margin: 0,
                    lineHeight: "16px",
                    padding: "0 6px",
                  }}
                >
                  Already Partial
                </Tag>
              )}
            </Flex>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {ticket?.ticketNo} · Progress update
            </Text>
          </Flex>
        </Flex>
      }
    >
      <Divider style={{ margin: "12px 0 20px" }} />

      <Form form={form} layout="vertical" onFinish={onFinish}>
        <Form.Item
          name="note"
          label={
            <Flex align="center" gap={6}>
              <Text strong style={{ fontSize: 13 }}>
                What work was completed and what is pending?
              </Text>
            </Flex>
          }
          required
          rules={[
            {
              required: true,
              message: "Please describe the work completed and what is pending",
            },
          ]}
          extra={
            <Text type="secondary" style={{ fontSize: 11 }}>
              Example: Hardware issue fixed temporarily. Replacement part
              installation is pending.
            </Text>
          }
        >
          <Input.TextArea
            rows={3}
            placeholder="Describe completed work and pending tasks..."
            showCount
            maxLength={500}
            style={{ borderRadius: 8 }}
          />
        </Form.Item>

        <Form.Item
          label={
            <Flex align="center" gap={8}>
              <FileImageOutlined
                style={{ color: isTechnician ? "#ef4444" : BRAND }}
              />
              <Text strong style={{ fontSize: 13 }}>
                Progress Photos
              </Text>
              {isTechnician ? (
                <Tag
                  color="red"
                  style={{
                    fontSize: 10,
                    borderRadius: 10,
                    margin: 0,
                    lineHeight: "16px",
                    padding: "0 6px",
                  }}
                >
                  Required
                </Tag>
              ) : (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  ({fileList.length}/{MAX_FILES}) · optional
                </Text>
              )}
              {isTechnician && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  ({fileList.length}/{MAX_FILES})
                </Text>
              )}
            </Flex>
          }
          help={
            isTechnician && fileList.length === 0 ? (
              <Text style={{ fontSize: 11, color: "#9ca3af" }}>
                At least 1 photo is required to proceed.
              </Text>
            ) : null
          }
        >
          {fileList.length < MAX_FILES && (
            <Upload.Dragger
              {...uploadProps}
              openFileDialogOnClick
              onClick={armFilePick}
              style={{
                borderRadius: 10,
                borderColor:
                  isTechnician && fileList.length === 0
                    ? "#fca5a5"
                    : `${CYAN}55`,
                background:
                  isTechnician && fileList.length === 0 ? "#fff5f5" : undefined,
              }}
            >
              <InboxOutlined
                style={{
                  color:
                    isTechnician && fileList.length === 0 ? "#ef4444" : CYAN,
                  fontSize: 26,
                }}
              />
              <p
                style={{
                  margin: "6px 0 2px",
                  fontSize: 13,
                  fontWeight: 500,
                  color: "#374151",
                }}
              >
                Click or drag images
              </p>
              <p style={{ margin: 0, fontSize: 11, color: "#9ca3af" }}>
                JPG / PNG · max {MAX_FILES}
                {isTechnician && " · at least 1 required"}
              </p>
            </Upload.Dragger>
          )}
          {fileList.length > 0 && (
            <Flex gap={8} wrap="wrap" style={{ marginTop: 10 }}>
              {fileList.map((f) => (
                <div key={f.uid} style={{ position: "relative" }}>
                  {previews[f.uid] ? (
                    <img
                      src={previews[f.uid]}
                      alt={f.name}
                      style={{
                        width: 72,
                        height: 72,
                        objectFit: "cover",
                        borderRadius: 8,
                        border: "1.5px solid #f0f0f0",
                      }}
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      setFileList((p) => p.filter((x) => x.uid !== f.uid))
                    }
                    style={{
                      position: "absolute",
                      top: -6,
                      right: -6,
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: "#ff4d4f",
                      border: "none",
                      color: "#fff",
                      fontSize: 11,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </Flex>
          )}
        </Form.Item>
      </Form>
    </Modal>
  );
}
