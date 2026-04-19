// PartialDoneModal.jsx — can be submitted multiple times (PENDING → PARTIAL_DONE → PARTIAL_DONE...)
import React, { useState } from "react";
import {
  Modal, Form, Input, Typography, Divider, Upload, Flex, message, Tag,
} from "antd";
import { SyncOutlined, InboxOutlined, FileImageOutlined } from "@ant-design/icons";
import { useUpdateTicketStatusMutation } from "@redux/api/ticketApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text } = Typography;
const BRAND = "#701a40";
const CYAN = "#0891b2";
const MAX_FILES = 5;

export default function PartialDoneModal({ ticket, onClose }) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState([]);
  const [updateStatus, { isLoading }] = useUpdateTicketStatusMutation();

  const onFinish = async (values) => {
    try {
      const formData = new FormData();
      formData.append("status", "PARTIAL_DONE");
      if (values.note) formData.append("note", values.note);
      fileList.forEach((f) => f.originFileObj && formData.append("proofPhotos", f.originFileObj));
      await updateStatus({ id: ticket.id, body: formData }).unwrap();
      notify("success", { message: "Status updated to Partial Done" });
      onClose();
    } catch (err) {
      notify("error", { message: "Update failed", description: Helpers.errorHandler(err) });
    }
  };

  const uploadProps = {
    multiple: true,
    accept: "image/jpeg,image/png",
    fileList,
    beforeUpload: (file) => {
      if (fileList.length >= MAX_FILES) { message.warning(`Max ${MAX_FILES}`); return Upload.LIST_IGNORE; }
      if (!["image/jpeg", "image/png"].includes(file.type)) { message.error("JPG/PNG only"); return Upload.LIST_IGNORE; }
      setFileList((p) => [...p, { ...file, uid: file.uid, originFileObj: file, name: file.name, status: "done" }]);
      return false;
    },
    onRemove: (file) => setFileList((p) => p.filter((f) => f.uid !== file.uid)),
  };

  const isPartialAlready = ticket?.status === "PARTIAL_DONE";

  return (
    <Modal
      open
      centered
      width={480}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Mark Partial Done"
      confirmLoading={isLoading}
      okButtonProps={{
        style: { background: CYAN, borderColor: CYAN, height: 38, borderRadius: 8, fontWeight: 600 },
        icon: <SyncOutlined />,
      }}
      cancelButtonProps={{ style: { height: 38, borderRadius: 8 } }}
      title={
        <Flex align="center" gap={12} style={{ padding: "4px 0" }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: "#ecfeff", border: "1.5px solid #a5f3fc",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <SyncOutlined style={{ color: CYAN, fontSize: 18 }} />
          </div>
          <Flex vertical gap={1}>
            <Flex align="center" gap={8}>
              <Text strong style={{ fontSize: 15 }}>Mark Partial Done</Text>
              {isPartialAlready && (
                <Tag color="cyan" style={{ fontSize: 10, borderRadius: 10, margin: 0, lineHeight: "16px", padding: "0 6px" }}>
                  Already Partial
                </Tag>
              )}
            </Flex>
            <Text type="secondary" style={{ fontSize: 12 }}>{ticket?.ticketNo} · Progress update</Text>
          </Flex>
        </Flex>
      }
    >
      <Divider style={{ margin: "12px 0 20px" }} />

      <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
        <Form.Item
          name="note"
          label={
            <Flex align="center" gap={6}>
              <Text strong style={{ fontSize: 13 }}>Progress Note</Text>
              <Text type="secondary" style={{ fontSize: 11 }}>(optional)</Text>
            </Flex>
          }
        >
          <Input.TextArea
            rows={3}
            placeholder="What was done partially? What's pending?"
            showCount maxLength={500}
            style={{ borderRadius: 8 }}
          />
        </Form.Item>

        <Form.Item
          label={
            <Flex align="center" gap={8}>
              <FileImageOutlined style={{ color: BRAND }} />
              <Text strong style={{ fontSize: 13 }}>Progress Photos</Text>
              <Text type="secondary" style={{ fontSize: 11 }}>({fileList.length}/{MAX_FILES}) · optional</Text>
            </Flex>
          }
        >
          {fileList.length < MAX_FILES && (
            <Upload.Dragger
              {...uploadProps}
              style={{ borderRadius: 10, borderColor: `${CYAN}55` }}
              showUploadList={false}
            >
              <InboxOutlined style={{ color: CYAN, fontSize: 26 }} />
              <p style={{ margin: "6px 0 2px", fontSize: 13, fontWeight: 500, color: "#374151" }}>
                Click or drag images
              </p>
              <p style={{ margin: 0, fontSize: 11, color: "#9ca3af" }}>JPG / PNG · max {MAX_FILES}</p>
            </Upload.Dragger>
          )}
          {fileList.length > 0 && (
            <Flex gap={8} wrap="wrap" style={{ marginTop: 10 }}>
              {fileList.map((f) => (
                <div key={f.uid} style={{ position: "relative" }}>
                  <img
                    src={URL.createObjectURL(f.originFileObj ?? f)}
                    alt={f.name}
                    style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: "1.5px solid #f0f0f0" }}
                  />
                  <button
                    type="button"
                    onClick={() => setFileList((p) => p.filter((x) => x.uid !== f.uid))}
                    style={{
                      position: "absolute", top: -6, right: -6, width: 18, height: 18,
                      borderRadius: "50%", background: "#ff4d4f", border: "none",
                      color: "#fff", fontSize: 11, cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >×</button>
                </div>
              ))}
            </Flex>
          )}
        </Form.Item>
      </Form>
    </Modal>
  );
}