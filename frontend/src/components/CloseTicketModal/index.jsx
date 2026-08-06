// src/components/CloseTicketModal.jsx
// Shared by Admin + Technician — isAdmin prop controls label & button color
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
  CheckCircleOutlined,
  SolutionOutlined,
  InboxOutlined,
  FileImageOutlined,
} from "@ant-design/icons";
import { useCloseTicketMutation } from "@redux/api/ticketApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text } = Typography;
const BRAND = "#701a40";
const SUCCESS = "#3B6D11";
const MAX_FILES = 5;

function isAllowedImage(file) {
  return ["image/jpeg", "image/png"].includes(file.type);
}

export default function CloseTicketModal({ ticket, onClose, isAdmin = false }) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState([]);
  const [previews, setPreviews] = useState({});
  // Native file dialog blurs the window; ghost clicks after focus must not close.
  // Only arm from Upload onClick (dialog open) — not from drag-drop onChange.
  const pickingFile = useRef(false);
  const releasePickTimer = useRef(null);

  const [closeTicket, { isLoading }] = useCloseTicketMutation();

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
      // Absorb the synthetic click that lands on Cancel after the OS dialog closes.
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
    if (!isAdmin && fileList.length === 0) {
      notify("error", { message: "At least 1 proof photo is required" });
      return;
    }
    try {
      const formData = new FormData();
      formData.append("callOutcome", values.callOutcome);
      formData.append("workNotes", values.workNotes);
      if (values.note) formData.append("note", values.note);
      fileList.forEach(
        (f) =>
          f.originFileObj && formData.append("proofPhotos", f.originFileObj),
      );

      await closeTicket({ id: ticket.id, body: formData }).unwrap();
      notify("success", { message: "Ticket closed successfully" });
      onClose();
    } catch (err) {
      notify("error", {
        message: "Closure failed",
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
        notify("error", { message: "JPG / PNG only" });
        return Upload.LIST_IGNORE;
      }
      if (file.size > 10 * 1024 * 1024) {
        message.error("Each image must be <= 10 MB");
        return Upload.LIST_IGNORE;
      }
      return false; // keep local — submit with FormData
    },
    onChange: ({ fileList: next }) => {
      const cleaned = next
        .filter((f) => f.status !== "error")
        .filter((f) => !f.originFileObj || isAllowedImage(f.originFileObj))
        .slice(0, MAX_FILES);
      if (next.length > MAX_FILES) {
        notify("warning", { message: `Max ${MAX_FILES} images` });
      }
      setFileList(cleaned);
    },
    onRemove: (file) => setFileList((p) => p.filter((f) => f.uid !== file.uid)),
  };

  return (
    <Modal
      open
      centered
      width={540}
      closable={false}
      maskClosable={false}
      keyboard={false}
      destroyOnClose={false}
      getContainer={() => document.body}
      // Never close from Ant Design chrome — only via footer Cancel / success.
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
          style={{
            background: isAdmin ? "#cf1322" : SUCCESS,
            borderColor: isAdmin ? "#cf1322" : SUCCESS,
            height: 38,
            borderRadius: 8,
            fontWeight: 600,
          }}
          onClick={() => form.submit()}
        >
          {isAdmin ? "Force Close" : "Submit & Close"}
        </Button>,
      ]}
      title={
        <Flex align="center" gap={12} style={{ padding: "4px 0" }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: isAdmin ? "#fff1f0" : "#f6ffed",
              border: `1.5px solid ${isAdmin ? "#ffa39e" : "#b7eb8f"}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CheckCircleOutlined
              style={{ color: isAdmin ? "#cf1322" : SUCCESS, fontSize: 18 }}
            />
          </div>
          <Flex vertical gap={1}>
            <Text strong style={{ fontSize: 15 }}>
              {isAdmin ? "Force Close Ticket" : "Submit Resolution"}
            </Text>
            <Flex align="center" gap={6}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {ticket?.ticketNo}
              </Text>
              {isAdmin && (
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
                  Admin Override
                </Tag>
              )}
            </Flex>
          </Flex>
        </Flex>
      }
    >
      <Divider style={{ margin: "12px 0 20px" }} />

      <Form form={form} layout="vertical" onFinish={onFinish}>
        <Form.Item
          name="callOutcome"
          label={
            <Text strong style={{ fontSize: 13 }}>
              Visit Outcome
            </Text>
          }
          rules={[
            { required: true, message: "Required" },
            { min: 5 },
            { max: 100 },
          ]}
        >
          <Input
            prefix={<SolutionOutlined style={{ color: "#bfbfbf" }} />}
            placeholder="e.g. Issue resolved, Part replaced, Need follow-up visit"
            showCount
            maxLength={100}
            style={{ borderRadius: 8 }}
          />
        </Form.Item>

        <Form.Item
          name="workNotes"
          label={
            <Text strong style={{ fontSize: 13 }}>
              Work Performed
            </Text>
          }
          rules={[
            { required: true, message: "Required" },
            { min: 5 },
            { max: 500 },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Describe the work completed by the technician..."
            showCount
            maxLength={500}
            style={{ borderRadius: 8 }}
          />
        </Form.Item>

        <Form.Item
          name="note"
          label={
            <Text strong style={{ fontSize: 13 }}>
              Final Closing Note{" "}
              <Text type="secondary" style={{ fontWeight: 400, fontSize: 12 }}>
                (optional)
              </Text>
            </Text>
          }
        >
          <Input
            placeholder="Optional final note before closing the ticket"
            style={{ borderRadius: 8 }}
          />
        </Form.Item>

        <Form.Item
          label={
            <Flex align="center" gap={8}>
              <FileImageOutlined style={{ color: BRAND }} />
              <Text strong style={{ fontSize: 13 }}>
                Proof Photos{!isAdmin && <Text type="danger"> *</Text>}
              </Text>
              <Text type="secondary" style={{ fontSize: 11 }}>
                ({fileList.length}/{MAX_FILES}){" "}
                {isAdmin ? "· optional" : "· required"}
              </Text>
            </Flex>
          }
        >
          {fileList.length < MAX_FILES && (
            <Upload.Dragger
              {...uploadProps}
              openFileDialogOnClick
              onClick={armFilePick}
              style={{ borderRadius: 10, borderColor: `${BRAND}55` }}
            >
              <InboxOutlined style={{ color: BRAND, fontSize: 28 }} />
              <p
                style={{
                  margin: "6px 0 2px",
                  fontSize: 13,
                  fontWeight: 500,
                  color: "#374151",
                }}
              >
                Click or drag to upload
              </p>
              <p style={{ margin: 0, fontSize: 11, color: "#9ca3af" }}>
                JPG / PNG · max {MAX_FILES} photos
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
